#!/usr/bin/env bash
#
# Instalador de Stock Lab para Debian 12 (LXC o VM).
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

msg() { printf '\n\033[1;34m[%s]\033[0m %s\n' "stock-lab" "$*"; }
die() { printf '\n\033[1;31m[error]\033[0m %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || die "Ejecuta este instalador como root."
[ -f /etc/debian_version ] || die "Este instalador está pensado para Debian/Ubuntu."

export DEBIAN_FRONTEND=noninteractive

msg "Instalando paquetes base..."
apt-get update -qq
apt-get install -y -qq curl ca-certificates git gnupg nginx mariadb-server openssl

msg "Instalando Node.js 22..."
install -d -m 0755 /etc/apt/keyrings
rm -f /etc/apt/keyrings/nodesource.gpg
curl -fsSL https://deb.nodesource.com/gpgkey/nodesource-repo.gpg.key \
  | gpg --batch --yes --dearmor -o /etc/apt/keyrings/nodesource.gpg
echo "deb [signed-by=/etc/apt/keyrings/nodesource.gpg] https://deb.nodesource.com/node_22.x nodistro main" \
  > /etc/apt/sources.list.d/nodesource.list
apt-get update -qq
apt-get install -y -qq nodejs

msg "Descargando Stock Lab (${BRANCH})..."
if [ -d "$APP_DIR/.git" ]; then
  git -C "$APP_DIR" fetch --depth 1 origin "$BRANCH"
  git -C "$APP_DIR" reset --hard FETCH_HEAD
elif [ -e "$APP_DIR" ]; then
  die "$APP_DIR existe y no es un repositorio git. Muévelo o bórralo y vuelve a intentarlo."
else
  git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$APP_DIR"
fi

if ! id -u "$APP_USER" >/dev/null 2>&1; then
  useradd --system --user-group --home-dir "$APP_DIR" --shell /usr/sbin/nologin "$APP_USER"
fi
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

msg "Preparando MariaDB..."
systemctl enable --now mariadb
for _ in $(seq 1 30); do
  if mysqladmin --protocol=socket -uroot ping --silent >/dev/null 2>&1; then break; fi
  sleep 1
done

ENV_FILE="$APP_DIR/backend/.env"
DB_PASS=""
if [ -f "$ENV_FILE" ]; then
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

cat > "$ENV_FILE" <<EOF
DATABASE_URL="mysql://${DB_USER}:${DB_PASS}@127.0.0.1:3306/${DB_NAME}"
FETCH_INTERVAL_MINUTES=${FETCH_INTERVAL_MINUTES}
API_PORT=${API_PORT}
API_HOST=127.0.0.1
EOF
chown "$APP_USER:$APP_USER" "$ENV_FILE"
chmod 600 "$ENV_FILE"

run_as() {
  local dir="$1"
  local cmd="$2"
  runuser -u "$APP_USER" -- bash -c "cd '$dir' && $cmd"
}

rm -rf "$APP_DIR/backend/dist" "$APP_DIR/frontend/dist"

msg "Instalando dependencias del backend..."
run_as "$APP_DIR/backend" "npm ci"
msg "Aplicando esquema de base de datos..."
run_as "$APP_DIR/backend" "npm run db:push"
msg "Compilando backend..."
run_as "$APP_DIR/backend" "npm run build"
msg "Instalando y compilando frontend..."
run_as "$APP_DIR/frontend" "npm ci && npm run build"

msg "Configurando servicio systemd..."
install -m 0644 "$APP_DIR/deploy/systemd/stock-lab-api.service" /etc/systemd/system/stock-lab-api.service
systemctl daemon-reload
systemctl enable stock-lab-api
systemctl restart stock-lab-api

msg "Configurando Nginx..."
install -m 0644 "$APP_DIR/deploy/nginx/stock-lab.conf" /etc/nginx/sites-available/stock-lab
rm -f /etc/nginx/sites-enabled/default
ln -sf /etc/nginx/sites-available/stock-lab /etc/nginx/sites-enabled/stock-lab
nginx -t
systemctl enable --now nginx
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

CONTAINER_IP="$(hostname -I 2>/dev/null | tr ' ' '\n' | grep -E '^[0-9.]+$' | head -1 || true)"

msg "Stock Lab instalado correctamente."
printf '\n  Web:   http://%s/\n  API:   http://%s/health\n  Docs:  http://%s/docs\n  Logs:  journalctl -u stock-lab-api -f\n\n' \
  "${CONTAINER_IP:-<ip>}" "${CONTAINER_IP:-<ip>}" "${CONTAINER_IP:-<ip>}"
