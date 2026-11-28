#!/usr/bin/env bash
#
# Actualiza una instalación de Stock Lab creada con deploy/install.sh.
# Ejecutar como root dentro del contenedor/servidor.
#
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/stock-lab}"
APP_USER="${APP_USER:-stocklab}"
BRANCH="${BRANCH:-main}"
API_PORT="${API_PORT:-3000}"

msg() { printf '\n\033[1;34m[%s]\033[0m %s\n' "stock-lab" "$*"; }
die() { printf '\n\033[1;31m[error]\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Ejecuta esta actualización como root."
[ -d "$APP_DIR/.git" ] || die "No existe $APP_DIR. ¿Has ejecutado deploy/install.sh?"

# Tras el git reset este mismo script puede haber cambiado: reejecutamos la
# versión nueva antes de continuar con la compilación.
if [ "${STOCK_LAB_UPDATE_REEXEC:-0}" != "1" ]; then
  msg "Actualizando código (${BRANCH})..."
  git -C "$APP_DIR" fetch --depth 1 origin "$BRANCH"
  git -C "$APP_DIR" reset --hard FETCH_HEAD
  chown -R "$APP_USER:$APP_USER" "$APP_DIR"

  STOCK_LAB_UPDATE_REEXEC=1 \
    APP_DIR="$APP_DIR" APP_USER="$APP_USER" BRANCH="$BRANCH" API_PORT="$API_PORT" \
    exec bash "$APP_DIR/deploy/update.sh"
fi

run_as() {
  local dir="$1"
  local cmd="$2"
  runuser -u "$APP_USER" -- bash -c "cd '$dir' && $cmd"
}

rm -rf "$APP_DIR/backend/dist" "$APP_DIR/frontend/dist"

msg "Actualizando backend..."
run_as "$APP_DIR/backend" "npm ci && npm run db:push && npm run build"

msg "Actualizando frontend..."
run_as "$APP_DIR/frontend" "npm ci && npm run build"

msg "Actualizando configuración de sistema..."
install -m 0644 "$APP_DIR/deploy/systemd/stock-lab-api.service" /etc/systemd/system/stock-lab-api.service
install -m 0644 "$APP_DIR/deploy/nginx/stock-lab.conf" /etc/nginx/sites-available/stock-lab
ln -sf /etc/nginx/sites-available/stock-lab /etc/nginx/sites-enabled/stock-lab
systemctl daemon-reload
systemctl restart stock-lab-api
nginx -t
systemctl reload nginx

msg "Esperando a que el API responda..."
API_OK=0
for _ in $(seq 1 60); do
  if curl -fsS "http://127.0.0.1:${API_PORT}/health" >/dev/null 2>&1; then
    API_OK=1
    break
  fi
  sleep 2
done

if [ "$API_OK" -ne 1 ]; then
  printf '\nEl API no respondió. Últimos logs:\n'
  journalctl -u stock-lab-api --no-pager -n 40 || true
  exit 1
fi

msg "Stock Lab actualizado correctamente."
