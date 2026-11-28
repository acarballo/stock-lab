#!/usr/bin/env bash
#
# Crea un LXC en Proxmox VE e instala Stock Lab.
#
# Uso rápido (en el host Proxmox, como root):
#   bash -c "$(curl -fsSL https://raw.githubusercontent.com/acarballo/stock-lab/main/deploy/proxmox/stock-lab.sh)"
#
# Variables opcionales:
#   CTID=200 CT_HOSTNAME=stock-lab CORES=2 RAM=2048 DISK=8 STORAGE=local-lvm \
#   BRIDGE=vmbr0 IP=dhcp bash -c "$(curl -fsSL .../deploy/proxmox/stock-lab.sh)"
#
#   IP=192.168.1.50/24 GATEWAY=192.168.1.1 ...   # IP estática
#   ROOT_PASSWORD=...                            # contraseña root del CT
#   REPO_SLUG=usuario/repo REPO_REF=main         # fork/rama
#
set -euo pipefail

REPO_SLUG="${REPO_SLUG:-acarballo/stock-lab}"
REPO_REF="${REPO_REF:-main}"
REPO_URL="${REPO_URL:-https://github.com/${REPO_SLUG}.git}"
INSTALL_URL="${INSTALL_URL:-https://raw.githubusercontent.com/${REPO_SLUG}/${REPO_REF}/deploy/install.sh}"

CT_HOSTNAME="${CT_HOSTNAME:-stock-lab}"
CORES="${CORES:-2}"
RAM="${RAM:-2048}"
DISK="${DISK:-8}"
STORAGE="${STORAGE:-local-lvm}"
TEMPLATE_STORAGE="${TEMPLATE_STORAGE:-local}"
BRIDGE="${BRIDGE:-vmbr0}"
IP="${IP:-dhcp}"
GATEWAY="${GATEWAY:-}"
TEMPLATE_PATTERN="${TEMPLATE_PATTERN:-debian-12-standard}"
ROOT_PASSWORD="${ROOT_PASSWORD:-$(openssl rand -base64 18 | tr -d '/+=' | cut -c1-20)}"

msg() { printf '\n\033[1;34m[stock-lab]\033[0m %s\n' "$*"; }
die() { printf '\n\033[1;31m[error]\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Ejecuta este script como root en el host Proxmox."
command -v pct >/dev/null 2>&1 || die "pct no encontrado. ¿Estás en un host Proxmox VE?"
command -v pveam >/dev/null 2>&1 || die "pveam no encontrado. ¿Estás en un host Proxmox VE?"

CTID="${CTID:-$(pvesh get /cluster/nextid)}"

if pct status "$CTID" >/dev/null 2>&1; then
  die "El CT ${CTID} ya existe. Define CTID=<otro>."
fi

if ! pvesm status | awk 'NR > 1 {print $1}' | grep -qx "$STORAGE"; then
  die "El storage '${STORAGE}' no existe. Define STORAGE=<storage>."
fi
if ! pvesm status | awk 'NR > 1 {print $1}' | grep -qx "$TEMPLATE_STORAGE"; then
  die "El storage de plantillas '${TEMPLATE_STORAGE}' no existe."
fi

msg "Buscando plantilla ${TEMPLATE_PATTERN}..."
pveam update >/dev/null 2>&1 || true

TEMPLATE_NAME="$(pveam available --section system \
  | awk -v p="$TEMPLATE_PATTERN" '{for (i = 1; i <= NF; i++) if ($i ~ p) print $i}' \
  | sort -V | tail -1)"

[ -n "$TEMPLATE_NAME" ] || die "No se encontró ninguna plantilla que coincida con '${TEMPLATE_PATTERN}'."

TEMPLATE_PATH="$(pveam list "$TEMPLATE_STORAGE" | awk -v t="$TEMPLATE_NAME" 'index($1, t) {print $1}' | head -1)"

if [ -z "$TEMPLATE_PATH" ]; then
  msg "Descargando ${TEMPLATE_NAME} en ${TEMPLATE_STORAGE}..."
  pveam download "$TEMPLATE_STORAGE" "$TEMPLATE_NAME" >/dev/null
  TEMPLATE_PATH="$(pveam list "$TEMPLATE_STORAGE" | awk -v t="$TEMPLATE_NAME" 'index($1, t) {print $1}' | head -1)"
fi

[ -n "$TEMPLATE_PATH" ] || die "No se pudo localizar la plantilla descargada."

NET0="name=eth0,bridge=${BRIDGE},ip=${IP}"
if [ "$IP" != "dhcp" ]; then
  [ -n "$GATEWAY" ] || die "Con IP estática debes indicar GATEWAY."
  NET0="${NET0},gw=${GATEWAY}"
fi

msg "Creando LXC ${CTID} (${CT_HOSTNAME})..."
pct create "$CTID" "$TEMPLATE_PATH" \
  --hostname "$CT_HOSTNAME" \
  --cores "$CORES" \
  --memory "$RAM" \
  --rootfs "${STORAGE}:${DISK}" \
  --net0 "$NET0" \
  --unprivileged 1 \
  --features nesting=1 \
  --onboot 1 \
  --password "$ROOT_PASSWORD" \
  --description "Stock Lab - https://github.com/${REPO_SLUG}" >/dev/null

pct start "$CTID"

msg "Esperando red del contenedor..."
NET_OK=0
for _ in $(seq 1 60); do
  if pct exec "$CTID" -- getent hosts deb.debian.org >/dev/null 2>&1; then
    NET_OK=1
    break
  fi
  sleep 2
done
[ "$NET_OK" -eq 1 ] || die "El contenedor no tiene red/DNS. Revisa bridge, IP y GATEWAY."

msg "Instalando dependencias base dentro del CT..."
pct exec "$CTID" -- bash -c \
  "export DEBIAN_FRONTEND=noninteractive; apt-get update -qq; apt-get install -y -qq curl ca-certificates git" \
  >/dev/null

msg "Ejecutando instalador de Stock Lab..."
if ! pct exec "$CTID" -- bash -c "curl -fsSL '${INSTALL_URL}' -o /tmp/stock-lab-install.sh"; then
  die "No se pudo descargar ${INSTALL_URL}. ¿Está el repositorio/rama publicado?"
fi

if ! pct exec "$CTID" -- env REPO_URL="$REPO_URL" BRANCH="$REPO_REF" bash /tmp/stock-lab-install.sh; then
  printf '\nLa instalación falló. Logs del servicio:\n'
  pct exec "$CTID" -- journalctl -u stock-lab-api --no-pager -n 40 || true
  die "Revisa el CT ${CTID} y vuelve a ejecutar el instalador si es necesario."
fi

CONTAINER_IP="$(pct exec "$CTID" -- hostname -I 2>/dev/null \
  | tr ' ' '\n' | grep -E '^[0-9.]+$' | head -1 || true)"

msg "Despliegue completado."
printf '\n  Web:      http://%s/\n  Health:   http://%s/health\n  Swagger:  http://%s/docs\n  CTID:     %s\n  Root:     %s\n  Logs:     pct exec %s -- journalctl -u stock-lab-api -f\n  Update:   pct exec %s -- bash /opt/stock-lab/deploy/update.sh\n\n' \
  "${CONTAINER_IP:-<ip>}" "${CONTAINER_IP:-<ip>}" "${CONTAINER_IP:-<ip>}" \
  "$CTID" "$ROOT_PASSWORD" "$CTID" "$CTID"
