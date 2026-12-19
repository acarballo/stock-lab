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

STEP=0
TOTAL_STEPS=4
CURRENT_STEP=""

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
  printf '%s│%s  %sStock Lab · Actualización%s              %s│%s\n' \
    "$C_BLUE" "$C_RESET" "$C_BOLD" "$C_RESET" "$C_BLUE" "$C_RESET"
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
  fi
  exit "$code"
}

trap on_error ERR

if [[ "${EUID}" -ne 0 ]]; then
  msg_error "Ejecuta esta actualización como root."
  exit 1
fi
if [[ ! -d "$APP_DIR/.git" ]]; then
  msg_error "No existe $APP_DIR. ¿Has ejecutado deploy/install.sh?"
  exit 1
fi

# Tras el git reset este mismo script puede haber cambiado: reejecutamos la
# versión nueva antes de continuar con la compilación.
if [[ "${STOCK_LAB_UPDATE_REEXEC:-0}" != "1" ]]; then
  step "Actualizando código (${BRANCH})"
  git -C "$APP_DIR" fetch --depth 1 origin "$BRANCH"
  git -C "$APP_DIR" reset --hard FETCH_HEAD
  chown -R "$APP_USER:$APP_USER" "$APP_DIR"
  msg_ok "Código actualizado."

  STOCK_LAB_UPDATE_REEXEC=1 \
    APP_DIR="$APP_DIR" APP_USER="$APP_USER" BRANCH="$BRANCH" API_PORT="$API_PORT" \
    exec bash "$APP_DIR/deploy/update.sh"
fi

header

run_as() {
  local dir="$1"
  local cmd="$2"
  local home
  home="$(getent passwd "$APP_USER" 2>/dev/null | cut -d: -f6)"
  runuser -u "$APP_USER" -- env \
    -u DATABASE_URL \
    HOME="${home:-$APP_DIR}" \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false \
    bash -c "cd '$dir' && $cmd"
}

rm -rf "$APP_DIR/backend/dist" "$APP_DIR/frontend/dist"

step "Actualizando backend"
run_as "$APP_DIR/backend" "npm ci && npm run db:push && npm run build"
msg_ok "Backend actualizado."

step "Actualizando frontend"
run_as "$APP_DIR/frontend" "npm ci && npm run build"
msg_ok "Frontend actualizado."

step "Actualizando configuración del sistema"
if ! command -v mariadb-dump >/dev/null 2>&1 && ! command -v mysqldump >/dev/null 2>&1; then
  apt-get update -qq
  apt-get install -y -qq --no-install-recommends mariadb-client
fi
install -m 0644 "$APP_DIR/deploy/systemd/stock-lab-api.service" /etc/systemd/system/stock-lab-api.service
install -m 0644 "$APP_DIR/deploy/nginx/stock-lab.conf" /etc/nginx/sites-available/stock-lab
ln -sf /etc/nginx/sites-available/stock-lab /etc/nginx/sites-enabled/stock-lab
cat > /usr/local/bin/stock-lab-update <<EOF
#!/usr/bin/env bash
exec env APP_DIR="${APP_DIR}" APP_USER="${APP_USER}" BRANCH="${BRANCH}" \\
  bash "${APP_DIR}/deploy/update.sh" "\$@"
EOF
chmod 0755 /usr/local/bin/stock-lab-update
cat > /usr/local/bin/stock-lab-backup <<EOF
#!/usr/bin/env bash
exec env APP_DIR="${APP_DIR}" bash "${APP_DIR}/deploy/backup.sh" "\$@"
EOF
chmod 0755 /usr/local/bin/stock-lab-backup
cat > /usr/local/bin/stock-lab-restore <<EOF
#!/usr/bin/env bash
exec env APP_DIR="${APP_DIR}" APP_USER="${APP_USER}" bash "${APP_DIR}/deploy/restore.sh" "\$@"
EOF
chmod 0755 /usr/local/bin/stock-lab-restore
systemctl daemon-reload
systemctl restart stock-lab-api
nginx -t
systemctl reload nginx
msg_ok "Configuración actualizada."

step "Comprobando el API"
API_OK=0
for _ in $(seq 1 90); do
  if curl -fsS "http://127.0.0.1:${API_PORT}/health" >/dev/null 2>&1; then
    API_OK=1
    break
  fi
  sleep 2
done

if [[ "$API_OK" -ne 1 ]]; then
  printf '\nEl API no respondió. Últimos logs:\n'
  journalctl -u stock-lab-api --no-pager -n 40 || true
  exit 1
fi

msg_ok "Stock Lab actualizado correctamente."
