#!/usr/bin/env bash
#
# Restaura un backup SQL de Stock Lab. Pausa las importaciones y, si es posible,
# detiene el API durante la restauración. Deja las importaciones pausadas para
# que compruebes los datos antes de reanudarlas desde Administración.
#
# Uso: stock-lab-restore --latest [--yes]
#      stock-lab-restore /ruta/backup.sql.gz [--yes]
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/mysql-client.sh
source "${SCRIPT_DIR}/lib/mysql-client.sh"

APP_DIR="${APP_DIR:-/opt/stock-lab}"
APP_USER="${APP_USER:-stocklab}"
ENV_FILE="${ENV_FILE:-${APP_DIR}/backend/.env}"
BACKUP_DIR="${BACKUP_DIR:-${APP_DIR}/backups}"
INPUT=""
USE_LATEST=0
ASSUME_YES=0

msg_info() { printf '[INFO] %s\n' "$*"; }
msg_ok() { printf '[OK] %s\n' "$*"; }
msg_warn() { printf '[WARN] %s\n' "$*" >&2; }
msg_error() { printf '[ERROR] %s\n' "$*" >&2; }

usage() {
  cat <<EOF
Uso: stock-lab-restore [opciones] [FICHERO]

Opciones:
  --latest, -l       Usar el backup más reciente de ${BACKUP_DIR}
  --file, -f RUTA    Fichero de backup (.sql o .sql.gz)
  --yes, -y          No pedir confirmación
  -h, --help         Mostrar esta ayuda

El script pausa las importaciones, detiene stock-lab-api si está activo,
restaura la base de datos y vuelve a arrancar el API si lo detuvo. Las
importaciones quedan pausadas hasta que las reanudes en Administración.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --latest | -l)
      USE_LATEST=1
      shift
      ;;
    --file | -f)
      INPUT="${2:-}"
      [[ -n "$INPUT" ]] || { msg_error "Falta la ruta para --file"; exit 1; }
      shift 2
      ;;
    --yes | -y)
      ASSUME_YES=1
      shift
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    -*)
      msg_error "Opción no válida: $1"
      usage >&2
      exit 1
      ;;
    *)
      if [[ -n "$INPUT" ]]; then
        msg_error "Solo se puede indicar un fichero de backup."
        exit 1
      fi
      INPUT="$1"
      shift
      ;;
  esac
done

if [[ "$USE_LATEST" -eq 1 && -n "$INPUT" ]]; then
  msg_error "Usa --latest o un fichero, no ambos."
  exit 1
fi

if [[ "$USE_LATEST" -eq 1 ]]; then
  INPUT="$(find "$BACKUP_DIR" -maxdepth 1 -type f -name 'stock_lab-*.sql.gz' -print 2>/dev/null | sort | tail -1)"
  if [[ -z "$INPUT" ]]; then
    msg_error "No se encontraron backups en ${BACKUP_DIR}."
    exit 1
  fi
fi

if [[ -z "$INPUT" ]]; then
  usage >&2
  exit 1
fi

if [[ ! -f "$INPUT" || ! -r "$INPUT" ]]; then
  msg_error "No existe o no se puede leer el backup: ${INPUT}"
  exit 1
fi
if [[ ! -s "$INPUT" ]]; then
  msg_error "El fichero de backup está vacío: ${INPUT}"
  exit 1
fi

if [[ "$INPUT" == *.gz ]]; then
  if ! command -v gzip >/dev/null 2>&1; then
    msg_error "No se encontró gzip."
    exit 1
  fi
  if ! gzip -t "$INPUT"; then
    msg_error "El fichero gzip está corrupto: ${INPUT}"
    exit 1
  fi
fi

MYSQL_BIN="$(find_mysql_client_bin || true)"
if [[ -z "$MYSQL_BIN" ]]; then
  msg_error "No se encontró mariadb ni mysql. Instala mariadb-client."
  exit 1
fi

MYSQL_CNF_FILE=""
cleanup() {
  if [[ -n "${MYSQL_CNF_FILE:-}" ]]; then
    rm -f "$MYSQL_CNF_FILE"
  fi
}
trap cleanup EXIT

prepare_mysql_client "$ENV_FILE"

printf 'Backup:       %s\n' "$INPUT"
printf 'Base de datos: %s\n' "$DB_NAME"

if [[ "$ASSUME_YES" -ne 1 ]]; then
  if [[ ! -t 0 ]]; then
    msg_error "No hay terminal interactiva; usa --yes para confirmar."
    exit 1
  fi
  read -r -p "¿Restaurar este backup? Se reemplazarán las tablas actuales [s/N]: " answer
  case "${answer,,}" in
    s | si | sí | y | yes) ;;
    *)
      msg_info "Restauración cancelada."
      exit 0
      ;;
  esac
fi

# Pausar importaciones antes de tocar la base de datos.
FLAG_FILE="${IMPORT_CONTROL_FILE:-${APP_DIR}/backend/.imports-paused}"
mkdir -p "$(dirname "$FLAG_FILE")"
if [[ ! -e "$FLAG_FILE" ]]; then
  printf '%s\n' "$(date -u +%Y-%m-%dT%H:%M:%S.000Z)" > "$FLAG_FILE"
  chmod 600 "$FLAG_FILE"
  if id -u "$APP_USER" >/dev/null 2>&1; then
    chown "${APP_USER}:${APP_USER}" "$FLAG_FILE" 2>/dev/null || true
  fi
  msg_info "Importaciones pausadas (${FLAG_FILE})."
else
  msg_info "Importaciones ya pausadas (${FLAG_FILE})."
fi

SERVICE_STOPPED=0
if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet stock-lab-api 2>/dev/null; then
  if [[ "${EUID}" -ne 0 ]]; then
    msg_error "El servicio stock-lab-api está activo. Ejecuta este script como root para detenerlo."
    exit 1
  fi
  systemctl stop stock-lab-api
  SERVICE_STOPPED=1
  msg_info "Servicio stock-lab-api detenido."
fi

msg_info "Restaurando ${INPUT} en ${DB_NAME}..."
if [[ "$INPUT" == *.gz ]]; then
  if ! gzip -dc "$INPUT" | "$MYSQL_BIN" \
    --defaults-extra-file="$MYSQL_CNF_FILE" \
    --default-character-set=utf8mb4 \
    "$DB_NAME"; then
    msg_error "Error restaurando el backup. El API permanece detenido si estaba activo."
    exit 1
  fi
else
  if ! "$MYSQL_BIN" \
    --defaults-extra-file="$MYSQL_CNF_FILE" \
    --default-character-set=utf8mb4 \
    "$DB_NAME" < "$INPUT"; then
    msg_error "Error restaurando el backup. El API permanece detenido si estaba activo."
    exit 1
  fi
fi

if [[ "$SERVICE_STOPPED" -eq 1 ]]; then
  if ! systemctl start stock-lab-api; then
    msg_error "El backup se restauró, pero no se pudo arrancar stock-lab-api."
    exit 1
  fi
  msg_ok "Servicio stock-lab-api arrancado de nuevo."
else
  msg_warn "El servicio stock-lab-api no estaba activo; arráncalo cuando corresponda."
fi

msg_ok "Backup restaurado correctamente."
msg_info "Las importaciones siguen pausadas. Verifica los datos y reanúdalas desde Administración."
