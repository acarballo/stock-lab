#!/usr/bin/env bash
#
# Instalador de Stock Lab para Debian 13/12 (LXC o VM).
# Pensado para ejecutarse como root: instala Node 22, MariaDB, Nginx,
# compila backend/frontend y deja el API como servicio systemd.
#
set -euo pipefail

REPO_URL="${REPO_URL:-https://github.com/acarballo/stock-lab.git}"
BRANCH="${BRANCH:-main}"
APP_DIR="${APP_DIR:-/opt/stock-lab}"
APP_USER="${APP_USER:-stocklab}"
DB_NAME="${DB_NAME:-stock_lab}"
DB_USER="${DB_USER:-stocklab}"
API_PORT="${API_PORT:-3000}"
FETCH_INTERVAL_MINUTES="${FETCH_INTERVAL_MINUTES:-5}"
SKIP_GIT="${SKIP_GIT:-0}"

STEP=0
TOTAL_STEPS=12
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
  printf '%s│%s  %sStock Lab · Instalador LXC%s              %s│%s\n' \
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
  msg_error "Ejecuta este instalador como root."
  exit 1
fi
if [[ ! -f /etc/debian_version ]]; then
  msg_error "Este instalador está pensado para Debian/Ubuntu."
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive

header

step "Instalando paquetes del sistema"
apt-get update -qq
apt-get install -y -qq --no-install-recommends \
  ca-certificates curl gnupg git nginx mariadb-server mariadb-client openssl
msg_ok "Paquetes del sistema instalados."

step "Instalando Node.js 22"
install -d -m 0755 /etc/apt/keyrings
rm -f /etc/apt/keyrings/nodesource.gpg
curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
  | gpg --batch --yes --dearmor -o /etc/apt/keyrings/nodesource.gpg
echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" \
  > /etc/apt/sources.list.d/nodesource.list
apt-get update -qq
apt-get install -y -qq nodejs
msg_ok "Node.js listo."

if [[ "$SKIP_GIT" == "1" ]]; then
  step "Usando repositorio ya clonado"
  if [[ ! -d "$APP_DIR/.git" ]]; then
    msg_error "SKIP_GIT=1 pero ${APP_DIR} no contiene un repositorio git."
    exit 1
  fi
  msg_ok "Repositorio existente en ${APP_DIR}."
else
  step "Descargando Stock Lab (${BRANCH})"
  if [[ -d "$APP_DIR/.git" ]]; then
    git -C "$APP_DIR" fetch --depth 1 origin "$BRANCH"
    git -C "$APP_DIR" reset --hard FETCH_HEAD
  elif [[ -e "$APP_DIR" ]]; then
    msg_error "$APP_DIR existe y no es un repositorio git. Muévelo o bórralo y vuelve a intentarlo."
    exit 1
  else
    git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
  fi
  msg_ok "Repositorio descargado."
fi

step "Creando usuario y permisos"
if ! id -u "$APP_USER" >/dev/null 2>&1; then
  useradd --system --user-group --home-dir "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
fi
chown -R "$APP_USER:$APP_USER" "$APP_DIR"
msg_ok "Usuario ${APP_USER} preparado."

step "Preparando MariaDB"
systemctl enable --now mariadb
for _ in $(seq 1 30); do
  if mysqladmin --protocol=socket -uroot ping --silent >/dev/null 2>&1; then break; fi
  sleep 1
done

ENV_FILE="$APP_DIR/backend/.env"
DB_PASS=""
if [[ -f "$ENV_FILE" ]]; then
  DB_PASS="$(sed -n 's|^DATABASE_URL=.*://[^:]*:\([^@]*\)@.*|\1|p' "$ENV_FILE" | head -1)"
fi
DB_PASS="${DB_PASS:-$(openssl rand -hex 16)}"
DB_PASS_SQL="${DB_PASS//\'/\'\'}"

mysql --protocol=socket -uroot <<SQL
CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\`
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS_SQL}';
CREATE USER IF NOT EXISTS '${DB_USER}'@'127.0.0.1' IDENTIFIED BY '${DB_PASS_SQL}';
ALTER USER '${DB_USER}'@'localhost' IDENTIFIED BY '${DB_PASS_SQL}';
ALTER USER '${DB_USER}'@'127.0.0.1' IDENTIFIED BY '${DB_PASS_SQL}';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'localhost';
GRANT ALL PRIVILEGES ON \`${DB_NAME}\`.* TO '${DB_USER}'@'127.0.0.1';
FLUSH PRIVILEGES;
SQL
msg_ok "Base de datos configurada."

step "Escribiendo variables de entorno"
cat > "$ENV_FILE" <<EOF
DATABASE_URL="mysql://${DB_USER}:${DB_PASS}@127.0.0.1:3306/${DB_NAME}"
FETCH_INTERVAL_MINUTES=${FETCH_INTERVAL_MINUTES}
API_PORT=${API_PORT}
API_HOST=127.0.0.1
EOF
chown "$APP_USER:$APP_USER" "$ENV_FILE"
chmod 600 "$ENV_FILE"
msg_ok "Variables de entorno preparadas."

run_as() {
  local dir="$1"
  local cmd="$2"
  local home
  home="$(getent passwd "$APP_USER" 2>/dev/null | cut -d: -f6)"
  runuser -u "$APP_USER" -- env \
    HOME="${home:-$APP_DIR}" \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false \
    bash -c "cd '$dir' && $cmd"
}

rm -rf "$APP_DIR/backend/dist" "$APP_DIR/frontend/dist"

step "Instalando y compilando backend"
run_as "$APP_DIR/backend" "npm ci"
run_as "$APP_DIR/backend" "npm run db:push"
run_as "$APP_DIR/backend" "npm run build"
msg_ok "Backend compilado."

step "Instalando y compilando frontend"
run_as "$APP_DIR/frontend" "npm ci && npm run build"
msg_ok "Frontend compilado."

step "Configurando servicio systemd"
install -m 0644 "$APP_DIR/deploy/systemd/stock-lab-api.service" /etc/systemd/system/stock-lab-api.service
systemctl daemon-reload
systemctl enable stock-lab-api
systemctl restart stock-lab-api
msg_ok "Servicio stock-lab-api activo."

step "Configurando Nginx"
install -m 0644 "$APP_DIR/deploy/nginx/stock-lab.conf" /etc/nginx/sites-available/stock-lab
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/stock-lab /etc/nginx/sites-enabled/stock-lab
nginx -t
systemctl enable --now nginx
systemctl reload nginx
msg_ok "Nginx configurado."

step "Instalando comando de actualización"
cat > /usr/local/bin/stock-lab-update <<EOF
#!/usr/bin/env bash
exec env APP_DIR="${APP_DIR}" APP_USER="${APP_USER}" BRANCH="${BRANCH}" \\
  bash "${APP_DIR}/deploy/update.sh" "\$@"
EOF
chmod 0755 /usr/local/bin/stock-lab-update
msg_ok "Comando stock-lab-update instalado."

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

CONTAINER_IP="$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9.]+$' | head -1 || true)"
[[ -n "$CONTAINER_IP" ]] || CONTAINER_IP="<ip>"

msg_ok "Stock Lab instalado correctamente."
cat <<EOF
  Web:        http://${CONTAINER_IP}/
  Health:     http://${CONTAINER_IP}/health
  Swagger:    http://${CONTAINER_IP}/docs
  Config:     ${ENV_FILE}
  Actualizar: stock-lab-update
  Logs:       journalctl -u stock-lab-api -f
EOF
