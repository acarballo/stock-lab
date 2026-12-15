#!/usr/bin/env bash
#
# Crea un LXC en Proxmox VE e instala Stock Lab.
#
# Uso rápido (en el host Proxmox, como root):
#   bash -c "$(curl -fsSL https://raw.githubusercontent.com/acarballo/stock-lab/main/deploy/proxmox/stock-lab.sh)"
#
# Modos (STOCK_LAB_MODE): interactive (por defecto), default, external,
# advanced, noninteractive.
#
# Variables opcionales:
#   CTID=200 CT_HOSTNAME=stock-lab CT_CORES=2 CT_RAM=2048 CT_DISK=8 \
#   CT_STORAGE=local-lvm CT_BRIDGE=vmbr0 CT_IP=dhcp \
#   bash -c "$(curl -fsSL .../deploy/proxmox/stock-lab.sh)"
#
#   CT_IP=192.168.1.50/24 CT_GATEWAY=192.168.1.1   # IP estática
#   DEBIAN_MAJOR=12                                # forzar Debian 12
#   ROOT_PASSWORD=...                              # contraseña root del CT
#   REPO_SLUG=usuario/repo REPO_REF=main           # fork/rama
#
# Base de datos:
#   DB_MODE=local|external
#   DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD
#   DATABASE_URL=...        # override avanzado
#   STOCK_LAB_ENV_FILE=...  # fichero .env en el host Proxmox
#
set -euo pipefail

APP="Stock Lab"
APP_DIR="/opt/stock-lab"

REPO_URL="${STOCK_LAB_REPO_URL:-${REPO_URL:-https://github.com/${REPO_SLUG:-acarballo/stock-lab}.git}}"
REPO_REF="${REPO_REF:-main}"

DB_MODE="${DB_MODE:-}"
DB_HOST="${DB_HOST:-}"
DB_PORT="${DB_PORT:-3306}"
DB_NAME="${DB_NAME:-stock_lab}"
DB_USER="${DB_USER:-stocklab}"
DB_PASSWORD="${DB_PASSWORD:-}"
DATABASE_URL="${DATABASE_URL:-}"
STOCK_LAB_ENV_FILE="${STOCK_LAB_ENV_FILE:-}"
APP_ENV_FILE=""

if [[ -z "$DB_MODE" ]]; then
  if [[ -n "$STOCK_LAB_ENV_FILE" || -n "$DATABASE_URL" || -n "$DB_HOST" || -n "$DB_PASSWORD" ]]; then
    DB_MODE="external"
  else
    DB_MODE="local"
  fi
fi

CTID="${CTID:-}"
CT_HOSTNAME="${CT_HOSTNAME:-stock-lab}"
CT_CORES="${CT_CORES:-${CORES:-2}}"
CT_RAM="${CT_RAM:-${RAM:-2048}}"
CT_DISK="${CT_DISK:-${DISK:-8}}"
CT_STORAGE="${CT_STORAGE:-${STORAGE:-local-lvm}}"
CT_TEMPLATE_STORAGE="${CT_TEMPLATE_STORAGE:-${TEMPLATE_STORAGE:-local}}"
CT_BRIDGE="${CT_BRIDGE:-${BRIDGE:-vmbr0}}"
CT_IP="${CT_IP:-${IP:-dhcp}}"
CT_GATEWAY="${CT_GATEWAY:-${GATEWAY:-}}"
DEBIAN_MAJOR="${DEBIAN_MAJOR:-13}"
TEMPLATE_PATTERN="${TEMPLATE_PATTERN:-}"
MODE="${STOCK_LAB_MODE:-interactive}"
ROOT_PASSWORD="${ROOT_PASSWORD:-}"
HOST_ARCH="$(dpkg --print-architecture 2>/dev/null || true)"
HAS_WHIPTAIL=0
STEP=0
TOTAL_STEPS=6
CURRENT_STEP=""
STORAGE_CHOICE=""
TMP_FILES=()

if [[ -t 1 && -z "${NO_COLOR:-}" ]]; then
  C_RESET=$'\033[0m'
  C_BLUE=$'\033[1;34m'
  C_GREEN=$'\033[1;32m'
  C_YELLOW=$'\033[1;33m'
  C_RED=$'\033[1;31m'
  C_BOLD=$'\033[1m'
else
  C_RESET=""
  C_BLUE=""
  C_GREEN=""
  C_YELLOW=""
  C_RED=""
  C_BOLD=""
fi

msg_info() { printf '%s[INFO]%s %s\n' "$C_BLUE" "$C_RESET" "$*"; }
msg_ok() { printf '%s[OK]%s %s\n' "$C_GREEN" "$C_RESET" "$*"; }
msg_warn() { printf '%s[WARN]%s %s\n' "$C_YELLOW" "$C_RESET" "$*"; }
msg_error() { printf '%s[ERROR]%s %s\n' "$C_RED" "$C_RESET" "$*" >&2; }

header() {
  printf '\n%s╭────────────────────────────────────────────╮%s\n' "$C_BLUE" "$C_RESET"
  printf '%s│%s  %sStock Lab · Instalador Proxmox VE%s        %s│%s\n' \
    "$C_BLUE" "$C_RESET" "$C_BOLD" "$C_RESET" "$C_BLUE" "$C_RESET"
  printf '%s│%s  Cotizaciones, dividendos y cartera        %s│%s\n' \
    "$C_BLUE" "$C_RESET" "$C_BLUE" "$C_RESET"
  printf '%s╰────────────────────────────────────────────╯%s\n\n' "$C_BLUE" "$C_RESET"
}

step() {
  STEP=$((STEP + 1))
  CURRENT_STEP="$*"
  printf '\n%s[%d/%d]%s %s\n' "$C_BLUE" "$STEP" "$TOTAL_STEPS" "$C_RESET" "$*"
}

on_error() {
  local code=$?
  if [[ -n "$CURRENT_STEP" ]]; then
    msg_error "Falló el paso: ${CURRENT_STEP} (código ${code})."
    printf 'Revisa la salida anterior y vuelve a ejecutar el instalador.\n' >&2
  fi
  exit "$code"
}

trap on_error ERR

cleanup_tmp() {
  local file
  for file in "${TMP_FILES[@]}"; do
    rm -f "$file"
  done
}
trap cleanup_tmp EXIT

if [[ "${EUID}" -ne 0 ]]; then
  msg_error "Ejecuta este script como root en el host Proxmox."
  exit 1
fi
command -v pct >/dev/null 2>&1 || { msg_error "pct no encontrado. ¿Estás en un host Proxmox VE?"; exit 1; }
command -v pveam >/dev/null 2>&1 || { msg_error "pveam no encontrado. ¿Estás en un host Proxmox VE?"; exit 1; }
command -v pvesh >/dev/null 2>&1 || { msg_error "pvesh no encontrado. ¿Estás en un host Proxmox VE?"; exit 1; }
command -v openssl >/dev/null 2>&1 || { msg_error "openssl no encontrado en el host."; exit 1; }

if [[ -z "$ROOT_PASSWORD" ]]; then
  ROOT_PASSWORD="$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-20)"
fi

if [[ -z "$HOST_ARCH" ]]; then
  case "$(uname -m)" in
    x86_64 | amd64) HOST_ARCH="amd64" ;;
    aarch64 | arm64) HOST_ARCH="arm64" ;;
  esac
fi

if [[ "$HOST_ARCH" != "amd64" && "$HOST_ARCH" != "arm64" ]]; then
  msg_error "Arquitectura no soportada: ${HOST_ARCH:-desconocida}. Se esperaba amd64 o arm64."
  exit 1
fi

if [[ -z "$REPO_URL" ]]; then
  msg_error "Define STOCK_LAB_REPO_URL con la URL del repositorio git."
  exit 1
fi

case "$MODE" in
  interactive | default | advanced | external | noninteractive) ;;
  *)
    msg_error "STOCK_LAB_MODE no válido: ${MODE}. Usa interactive, default, external, advanced o noninteractive."
    exit 1
    ;;
esac

if [[ ! -t 0 || ! -t 1 ]]; then
  if [[ "$MODE" != "noninteractive" && "$MODE" != "external" ]]; then
    msg_warn "No hay terminal interactiva; se usan los valores por defecto."
    MODE="noninteractive"
  fi
fi

if [[ -z "$CTID" ]]; then
  CTID="$(pvesh get /cluster/nextid)"
fi

ensure_whiptail() {
  if command -v whiptail >/dev/null 2>&1; then
    HAS_WHIPTAIL=1
    return 0
  fi

  if [[ "$MODE" == "noninteractive" || ! -t 0 ]]; then
    return 0
  fi

  msg_warn "whiptail no está instalado; se usará el menú de texto si no se puede instalar."
  if command -v apt-get >/dev/null 2>&1; then
    if apt-get update -qq >/dev/null 2>&1 &&
      apt-get install -y --no-install-recommends whiptail >/dev/null 2>&1; then
      HAS_WHIPTAIL=1
      msg_ok "whiptail instalado."
    else
      msg_warn "No se pudo instalar whiptail; continúo con el menú de texto."
    fi
  fi
}

wt() {
  whiptail --backtitle "Stock Lab · Proxmox VE" "$@"
}

choose_mode() {
  local choice

  if ((HAS_WHIPTAIL)); then
    choice="$(wt --title "Instalación de ${APP}" \
      --ok-button "Seleccionar" --cancel-button "Salir" \
      --menu "\nElige cómo quieres instalar ${APP}:\n" \
      22 78 7 \
      "default" "Instalación recomendada (Debian ${DEBIAN_MAJOR}, 2 CPU, 2 GB RAM, 8 GB)" \
      "external" "Conectar a una base de datos externa (sin MariaDB local)" \
      "advanced" "Configuración avanzada (recursos, storage, red, repositorio y BD)" \
      "exit" "Salir" \
      3>&1 1>&2 2>&3)" || exit 0
    MODE="$choice"
    return
  fi

  printf '%s\n' "Opciones de instalación:" \
    "  1) Instalación recomendada" \
    "  2) Base de datos externa (sin MariaDB local)" \
    "  3) Configuración avanzada" \
    "  4) Salir"
  read -r -p "Selecciona [1-4]: " choice

  case "$choice" in
    1) MODE="default" ;;
    2) MODE="external" ;;
    3) MODE="advanced" ;;
    4 | "") exit 0 ;;
    *)
      msg_error "Opción no válida."
      exit 1
      ;;
  esac
}

choose_debian() {
  local choice

  if ((HAS_WHIPTAIL)); then
    choice="$(wt --title "Versión de Debian" \
      --menu "\nSelecciona la versión base del contenedor:\n" 14 64 2 \
      "13" "Debian 13 (recomendado)" \
      "12" "Debian 12" \
      3>&1 1>&2 2>&3)" || exit 0
    DEBIAN_MAJOR="$choice"
    return
  fi

  printf 'Versión de Debian [13/12] [%s]: ' "$DEBIAN_MAJOR"
  read -r choice
  DEBIAN_MAJOR="${choice:-$DEBIAN_MAJOR}"
}

list_storage() {
  local content="$1"
  pvesm status -content "$content" 2>/dev/null | awk 'NR > 1 { print $1 }'
}

choose_storage() {
  local content="$1"
  local current="$2"
  local label="$3"
  local -a options=()
  mapfile -t options < <(list_storage "$content")

  if ((${#options[@]} == 0)); then
    msg_warn "No se encontraron storages con contenido ${content}; mantengo ${current}."
    STORAGE_CHOICE="$current"
    return
  fi

  if ((${#options[@]} == 1)); then
    STORAGE_CHOICE="${options[0]}"
    return
  fi

  local choice
  if ((HAS_WHIPTAIL)); then
    local -a menu=()
    local option
    for option in "${options[@]}"; do
      menu+=("$option" " ")
    done
    choice="$(wt --title "$label" \
      --default-item "$current" \
      --menu "\nSelecciona el storage:\n" 18 64 10 \
      "${menu[@]}" \
      3>&1 1>&2 2>&3)" || exit 0
    STORAGE_CHOICE="$choice"
    return
  fi

  printf '%s\n' "Storages disponibles para ${label}:"
  local index=1
  local option
  for option in "${options[@]}"; do
    printf '  %d) %s\n' "$index" "$option"
    index=$((index + 1))
  done
  read -r -p "Selecciona storage [${current}]: " choice
  if [[ -n "$choice" && "$choice" =~ ^[0-9]+$ ]]; then
    STORAGE_CHOICE="${options[$((choice - 1))]}"
  else
    STORAGE_CHOICE="${choice:-$current}"
  fi
}

choose_db_mode() {
  local choice

  if ((HAS_WHIPTAIL)); then
    choice="$(wt --title "Base de datos" \
      --ok-button "Seleccionar" --cancel-button "Volver" \
      --default-item "$DB_MODE" \
      --menu "\n¿Dónde quieres guardar los datos de ${APP}?\n" 16 76 3 \
      "local" "Instalar MariaDB dentro del contenedor (recomendado)" \
      "external" "Usar una base de datos MySQL/MariaDB externa" \
      3>&1 1>&2 2>&3)" || return 0
  else
    printf '%s\n' "Base de datos:" \
      "  1) MariaDB local en el contenedor (recomendado)" \
      "  2) Base de datos externa"
    read -r -p "Selecciona [1-2] (${DB_MODE}): " choice
    case "$choice" in
      1) choice="local" ;;
      2) choice="external" ;;
      *) return 0 ;;
    esac
  fi

  DB_MODE="$choice"
  if [[ "$DB_MODE" == "external" ]]; then
    configure_external_db
  fi
}

configure_external_db() {
  DB_MODE="external"

  if [[ -n "$STOCK_LAB_ENV_FILE" || -n "$DATABASE_URL" ]]; then
    return 0
  fi
  if [[ -n "$DB_HOST" && -n "$DB_NAME" && -n "$DB_USER" && -n "$DB_PASSWORD" ]]; then
    return 0
  fi

  if [[ "$MODE" == "noninteractive" || ! -t 0 ]]; then
    msg_error "DB_MODE=external requiere DATABASE_URL, STOCK_LAB_ENV_FILE o DB_HOST/DB_PASSWORD."
    exit 1
  fi

  if ((HAS_WHIPTAIL)); then
    DB_HOST="$(wt --title "Base de datos externa" \
      --inputbox "\nHost MySQL/MariaDB:" 10 68 "$DB_HOST" 3>&1 1>&2 2>&3)" || exit 0
    DB_PORT="$(wt --title "Base de datos externa" \
      --inputbox "\nPuerto:" 10 68 "$DB_PORT" 3>&1 1>&2 2>&3)" || exit 0
    DB_NAME="$(wt --title "Base de datos externa" \
      --inputbox "\nNombre de la base de datos:" 10 68 "$DB_NAME" 3>&1 1>&2 2>&3)" || exit 0
    DB_USER="$(wt --title "Base de datos externa" \
      --inputbox "\nUsuario:" 10 68 "$DB_USER" 3>&1 1>&2 2>&3)" || exit 0
    DB_PASSWORD="$(wt --title "Base de datos externa" \
      --passwordbox "\nContraseña del usuario:" 10 68 3>&1 1>&2 2>&3)" || exit 0
  else
    local value
    read -r -p "Host de la base de datos: " value; DB_HOST="${value:-$DB_HOST}"
    read -r -p "Puerto [${DB_PORT}]: " value; DB_PORT="${value:-$DB_PORT}"
    read -r -p "Base de datos [${DB_NAME}]: " value; DB_NAME="${value:-$DB_NAME}"
    read -r -p "Usuario [${DB_USER}]: " value; DB_USER="${value:-$DB_USER}"
    read -r -s -p "Contraseña: " DB_PASSWORD
    printf '\n'
  fi
}

validate_db_config() {
  if [[ "$DB_MODE" != "local" && "$DB_MODE" != "external" ]]; then
    msg_error "DB_MODE no válido: ${DB_MODE}. Usa local o external."
    exit 1
  fi

  if [[ "$DB_MODE" == "local" ]]; then
    return 0
  fi

  if [[ -n "$STOCK_LAB_ENV_FILE" ]]; then
    if [[ ! -f "$STOCK_LAB_ENV_FILE" || ! -r "$STOCK_LAB_ENV_FILE" ]]; then
      msg_error "STOCK_LAB_ENV_FILE no existe o no se puede leer: ${STOCK_LAB_ENV_FILE}"
      exit 1
    fi
    if ! grep -qE '^[[:space:]]*DATABASE_URL=.+' "$STOCK_LAB_ENV_FILE"; then
      msg_error "El fichero ${STOCK_LAB_ENV_FILE} no contiene DATABASE_URL."
      exit 1
    fi
    return 0
  fi

  if [[ -n "$DATABASE_URL" ]]; then
    return 0
  fi

  if [[ -z "$DB_HOST" || -z "$DB_NAME" || -z "$DB_USER" || -z "$DB_PASSWORD" ]]; then
    msg_error "Para DB_MODE=external indica STOCK_LAB_ENV_FILE, DATABASE_URL o DB_HOST/DB_NAME/DB_USER/DB_PASSWORD."
    exit 1
  fi
  if ! [[ "$DB_PORT" =~ ^[0-9]+$ ]] || ((DB_PORT < 1 || DB_PORT > 65535)); then
    msg_error "DB_PORT no válido: ${DB_PORT}"
    exit 1
  fi
  if ! [[ "$DB_HOST" =~ ^[A-Za-z0-9_.:-]+$ ]]; then
    msg_error "DB_HOST no válido: ${DB_HOST}"
    exit 1
  fi
  if ! [[ "$DB_NAME" =~ ^[A-Za-z0-9_.-]+$ ]]; then
    msg_error "DB_NAME no válido: ${DB_NAME}"
    exit 1
  fi
  if ! [[ "$DB_USER" =~ ^[A-Za-z0-9_.-]+$ ]]; then
    msg_error "DB_USER no válido: ${DB_USER}"
    exit 1
  fi
}

db_summary() {
  if [[ "$DB_MODE" == "local" ]]; then
    printf 'MariaDB local en el contenedor'
  elif [[ -n "$STOCK_LAB_ENV_FILE" ]]; then
    printf 'Externa (fichero %s)' "$STOCK_LAB_ENV_FILE"
  elif [[ -n "$DATABASE_URL" ]]; then
    printf 'Externa (DATABASE_URL)'
  else
    printf 'Externa (%s:%s/%s)' "$DB_HOST" "$DB_PORT" "$DB_NAME"
  fi
}

push_app_env_file() {
  pct push "$CTID" "$STOCK_LAB_ENV_FILE" "/root/stock-lab.env" --perms 600
  APP_ENV_FILE="/root/stock-lab.env"
  msg_ok "Fichero de entorno enviado al contenedor."
}

push_install_env() {
  local destination="$1"
  local staged="/tmp/stock-lab-install.$$"
  TMP_FILES+=("$staged")

  : > "$staged"
  chmod 600 "$staged"
  {
    printf 'DB_MODE=%q\n' "$DB_MODE"
    printf 'DB_HOST=%q\n' "$DB_HOST"
    printf 'DB_PORT=%q\n' "$DB_PORT"
    printf 'DB_NAME=%q\n' "$DB_NAME"
    printf 'DB_USER=%q\n' "$DB_USER"
    printf 'DB_PASSWORD=%q\n' "$DB_PASSWORD"
    printf 'DATABASE_URL=%q\n' "$DATABASE_URL"
    printf 'APP_ENV_FILE=%q\n' "$APP_ENV_FILE"
  } > "$staged"

  pct push "$CTID" "$staged" "$destination" --perms 600
}

advanced_settings() {
  choose_db_mode
  choose_debian
  choose_storage rootdir "$CT_STORAGE" "Storage del contenedor"
  CT_STORAGE="$STORAGE_CHOICE"
  choose_storage vztmpl "$CT_TEMPLATE_STORAGE" "Storage de plantillas"
  CT_TEMPLATE_STORAGE="$STORAGE_CHOICE"

  if ((HAS_WHIPTAIL)); then
    local values
    local ip_display="$CT_IP"
    [[ "$ip_display" == "dhcp" ]] && ip_display=""

    values="$(wt --title "Configuración avanzada" \
      --ok-button "Continuar" --cancel-button "Cancelar" \
      --form "\nAjusta los parámetros. Deja la IP vacía para DHCP:\n" \
      24 92 11 \
      "CTID:" 1 1 "$CTID" 1 22 14 0 \
      "Hostname:" 2 1 "$CT_HOSTNAME" 2 22 30 0 \
      "CPU:" 3 1 "$CT_CORES" 3 22 8 0 \
      "RAM MB:" 4 1 "$CT_RAM" 4 22 10 0 \
      "Disco GB:" 5 1 "$CT_DISK" 5 22 10 0 \
      "Bridge:" 6 1 "$CT_BRIDGE" 6 22 22 0 \
      "Repo URL:" 7 1 "$REPO_URL" 7 22 55 0 \
      "IP (vacío=DHCP):" 8 1 "$ip_display" 8 22 30 0 \
      "Gateway:" 9 1 "$CT_GATEWAY" 9 22 22 0 \
      3>&1 1>&2 2>&3)" || exit 0

    local -a form=()
    mapfile -t form <<< "$values"
    CTID="${form[0]:-$CTID}"
    CT_HOSTNAME="${form[1]:-$CT_HOSTNAME}"
    CT_CORES="${form[2]:-$CT_CORES}"
    CT_RAM="${form[3]:-$CT_RAM}"
    CT_DISK="${form[4]:-$CT_DISK}"
    CT_BRIDGE="${form[5]:-$CT_BRIDGE}"
    REPO_URL="${form[6]:-$REPO_URL}"

    local ip_value="${form[7]:-}"
    local gw_value="${form[8]:-}"
    if [[ -z "$ip_value" ]]; then
      CT_IP="dhcp"
      CT_GATEWAY=""
    else
      CT_IP="$ip_value"
      CT_GATEWAY="$gw_value"
    fi
    return
  fi

  local value
  read -r -p "CTID [${CTID}]: " value; CTID="${value:-$CTID}"
  read -r -p "Hostname [${CT_HOSTNAME}]: " value; CT_HOSTNAME="${value:-$CT_HOSTNAME}"
  read -r -p "CPU [${CT_CORES}]: " value; CT_CORES="${value:-$CT_CORES}"
  read -r -p "RAM MB [${CT_RAM}]: " value; CT_RAM="${value:-$CT_RAM}"
  read -r -p "Disco GB [${CT_DISK}]: " value; CT_DISK="${value:-$CT_DISK}"
  read -r -p "Bridge [${CT_BRIDGE}]: " value; CT_BRIDGE="${value:-$CT_BRIDGE}"
  read -r -p "Repo URL [${REPO_URL}]: " value; REPO_URL="${value:-$REPO_URL}"
  read -r -p "IP (vacío=DHCP) [${CT_IP}]: " value; CT_IP="${value:-$CT_IP}"
  if [[ "$CT_IP" != "dhcp" ]]; then
    read -r -p "Gateway [${CT_GATEWAY}]: " value; CT_GATEWAY="${value:-$CT_GATEWAY}"
  fi
}

validate_config() {
  if ! [[ "$CTID" =~ ^[0-9]+$ ]]; then
    msg_error "CTID no válido: ${CTID}"
    exit 1
  fi
  if pct status "$CTID" >/dev/null 2>&1; then
    msg_error "El CTID ${CTID} ya existe."
    exit 1
  fi
  if ! [[ "$CT_HOSTNAME" =~ ^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$ ]]; then
    msg_error "Hostname no válido: ${CT_HOSTNAME}"
    exit 1
  fi
  if ! [[ "$CT_CORES" =~ ^[0-9]+$ ]] || ((CT_CORES < 1)); then
    msg_error "CPU no válida: ${CT_CORES}"
    exit 1
  fi
  if ! [[ "$CT_RAM" =~ ^[0-9]+$ ]] || ((CT_RAM < 256)); then
    msg_error "RAM no válida: ${CT_RAM}"
    exit 1
  fi
  if ! [[ "$CT_DISK" =~ ^[0-9]+$ ]] || ((CT_DISK < 1)); then
    msg_error "Disco no válido: ${CT_DISK}"
    exit 1
  fi
  if [[ -z "$CT_BRIDGE" || -z "$REPO_URL" ]]; then
    msg_error "Bridge y repositorio son obligatorios."
    exit 1
  fi
  if ! [[ "$DEBIAN_MAJOR" =~ ^(12|13)$ ]]; then
    msg_error "DEBIAN_MAJOR no válido: ${DEBIAN_MAJOR}. Usa 12 o 13."
    exit 1
  fi

  local rootdirs vztmpls
  rootdirs="$(list_storage rootdir)"
  if [[ -n "$rootdirs" ]] && ! grep -Fqx "$CT_STORAGE" <<< "$rootdirs"; then
    msg_error "El storage '${CT_STORAGE}' no admite contenedores (rootdir)."
    exit 1
  fi

  vztmpls="$(list_storage vztmpl)"
  if [[ -n "$vztmpls" ]] && ! grep -Fqx "$CT_TEMPLATE_STORAGE" <<< "$vztmpls"; then
    msg_error "El storage '${CT_TEMPLATE_STORAGE}' no admite plantillas (vztmpl)."
    exit 1
  fi

  if [[ "$CT_IP" != "dhcp" ]]; then
    if [[ -z "$CT_GATEWAY" ]]; then
      msg_error "Con IP estática debes indicar gateway."
      exit 1
    fi
    if [[ "$CT_IP" != */* ]]; then
      msg_error "La IP estática debe incluir máscara (ej: 192.168.1.50/24)."
      exit 1
    fi
  fi
}

summary() {
  local network
  if [[ "$CT_IP" == "dhcp" ]]; then
    network="DHCP"
  else
    network="${CT_IP} · gw ${CT_GATEWAY}"
  fi

  cat <<EOF
Contenedor:     ${CTID} (${CT_HOSTNAME})
Sistema:        Debian ${DEBIAN_MAJOR} (${HOST_ARCH})
Recursos:       ${CT_CORES} CPU · ${CT_RAM} MB RAM · ${CT_DISK} GB disco
Storage:        ${CT_STORAGE} (contenedor) · ${CT_TEMPLATE_STORAGE} (plantillas)
Red:            ${CT_BRIDGE} · ${network}
Repositorio:    ${REPO_URL} (${REPO_REF})
Base de datos:  $(db_summary)
EOF
}

confirm_install() {
  printf '\n%sResumen de instalación%s\n' "$C_BOLD" "$C_RESET"
  summary

  if [[ "$MODE" == "noninteractive" || ! -t 0 ]]; then
    return 0
  fi

  local answer
  if ((HAS_WHIPTAIL)); then
    if ! wt --title "Confirmar instalación" \
      --yesno "$(summary)\n\n¿Crear el contenedor y continuar?" \
      22 78 --yes-button "Crear" --no-button "Cancelar"; then
      msg_warn "Instalación cancelada."
      exit 0
    fi
    return 0
  fi

  read -r -p "¿Crear el contenedor y continuar? [S/n]: " answer
  case "${answer,,}" in
    "" | s | si | y | yes) ;;
    *)
      msg_warn "Instalación cancelada."
      exit 0
      ;;
  esac
}

header
ensure_whiptail

if [[ "$MODE" == "interactive" ]]; then
  choose_mode
fi

if [[ "$MODE" == "exit" ]]; then
  exit 0
fi

if [[ "$MODE" == "external" ]]; then
  configure_external_db
  MODE="default"
fi

if [[ "$MODE" == "advanced" ]]; then
  advanced_settings
fi

if [[ "$DB_MODE" == "external" ]]; then
  configure_external_db
fi

if [[ -z "$TEMPLATE_PATTERN" ]]; then
  TEMPLATE_PATTERN="debian-${DEBIAN_MAJOR}-standard"
fi

validate_config
validate_db_config
confirm_install

step "Preparando plantilla ${TEMPLATE_PATTERN} (${HOST_ARCH})"
pveam update >/dev/null 2>&1 || true
TEMPLATE_NAME="$(pveam available --section system \
  | awk -v pattern="$TEMPLATE_PATTERN" -v arch="_${HOST_ARCH}." \
    'index($2, pattern) == 1 && index($2, arch) > 0 {print $2}' \
  | sort -V | tail -1)"
if [[ -z "$TEMPLATE_NAME" ]]; then
  msg_error "No se encontró ninguna plantilla ${TEMPLATE_PATTERN} para ${HOST_ARCH}."
  msg_error "Ejecuta 'pveam update' o revisa 'pveam available --section system'."
  exit 1
fi

if ! pveam list "$CT_TEMPLATE_STORAGE" | grep -Fq "$TEMPLATE_NAME"; then
  msg_info "Descargando ${TEMPLATE_NAME} en ${CT_TEMPLATE_STORAGE}..."
  pveam download "$CT_TEMPLATE_STORAGE" "$TEMPLATE_NAME"
fi

TEMPLATE="${CT_TEMPLATE_STORAGE}:vztmpl/${TEMPLATE_NAME}"
msg_ok "Plantilla lista: ${TEMPLATE_NAME}"

step "Creando contenedor ${CTID} (${CT_HOSTNAME})"
NET0="name=eth0,bridge=${CT_BRIDGE},ip=${CT_IP}"
if [[ "$CT_IP" != "dhcp" ]]; then
  NET0="${NET0},gw=${CT_GATEWAY}"
fi

pct create "$CTID" "$TEMPLATE" \
  --hostname "$CT_HOSTNAME" \
  --cores "$CT_CORES" \
  --memory "$CT_RAM" \
  --rootfs "${CT_STORAGE}:${CT_DISK}" \
  --net0 "$NET0" \
  --unprivileged 1 \
  --features nesting=1 \
  --onboot 1 \
  --password "$ROOT_PASSWORD" \
  --description "${APP} - ${REPO_URL}" >/dev/null
pct start "$CTID"
msg_ok "Contenedor creado e iniciado."

step "Esperando a que el contenedor tenga red"
NET_OK=0
for _ in $(seq 1 60); do
  if pct exec "$CTID" -- ip -4 addr show eth0 2>/dev/null | grep -q "inet "; then
    NET_OK=1
    break
  fi
  sleep 2
done
if [[ "$NET_OK" -ne 1 ]]; then
  msg_error "El contenedor no tiene red. Revisa bridge, IP y gateway."
  exit 1
fi
if ! pct exec "$CTID" -- getent hosts deb.debian.org >/dev/null 2>&1; then
  msg_error "El contenedor no resuelve DNS. Revisa la configuración de red."
  exit 1
fi
msg_ok "Red y DNS disponibles."

step "Instalando dependencias básicas"
pct exec "$CTID" -- bash -c \
  "export DEBIAN_FRONTEND=noninteractive; apt-get update -qq; apt-get install -y --no-install-recommends ca-certificates curl git"
msg_ok "Dependencias instaladas."

step "Clonando ${APP} (${REPO_REF})"
pct exec "$CTID" -- git clone --depth 1 --branch "$REPO_REF" "$REPO_URL" "$APP_DIR"
msg_ok "Repositorio clonado en ${APP_DIR}."

step "Ejecutando instalador de ${APP}"
if [[ "$DB_MODE" == "external" && -n "$STOCK_LAB_ENV_FILE" ]]; then
  push_app_env_file
fi
push_install_env "/root/stock-lab-install.env"

if ! pct exec "$CTID" -- env SKIP_GIT=1 REPO_URL="$REPO_URL" BRANCH="$REPO_REF" \
  INSTALL_ENV_FILE=/root/stock-lab-install.env \
  bash "${APP_DIR}/deploy/install.sh"; then
  pct exec "$CTID" -- rm -f /root/stock-lab-install.env /root/stock-lab.env \
    >/dev/null 2>&1 || true
  printf '\nLa instalación falló. Logs del servicio:\n'
  pct exec "$CTID" -- journalctl -u stock-lab-api --no-pager -n 40 || true
  msg_error "Revisa el CT ${CTID} y vuelve a ejecutar el instalador si es necesario."
  exit 1
fi

CONTAINER_IP="$(pct exec "$CTID" -- hostname -I 2>/dev/null \
  | tr ' ' '\n' | grep -E '^[0-9.]+$' | head -1 || true)"
[[ -n "$CONTAINER_IP" ]] || CONTAINER_IP="<ip>"

msg_ok "${APP} instalado en el contenedor ${CTID}."
cat <<EOF
  Web:       http://${CONTAINER_IP}/
  Health:    http://${CONTAINER_IP}/health
  Swagger:   http://${CONTAINER_IP}/docs
  Config:    ${APP_DIR}/backend/.env
  BD:        $(db_summary)
  Root:      ${ROOT_PASSWORD}
  Logs:      pct exec ${CTID} -- journalctl -u stock-lab-api -f
  Update:    pct exec ${CTID} -- stock-lab-update
EOF
