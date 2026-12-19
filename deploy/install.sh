#!/usr/bin/env bash
#
# Instalador de Stock Lab para Debian 13/12 (LXC o VM).
# Instala Node 22, Nginx y MariaDB local (o usa una base de datos externa),
# compila backend/frontend y deja el API como servicio systemd.
#
# Variables de base de datos:
#   DB_MODE=local|external
#   DB_HOST, DB_PORT, DB_NAME, DB_USER, DB_PASSWORD
#   DATABASE_URL (override avanzado) o APP_ENV_FILE / STOCK_LAB_ENV_FILE (fichero .env completo)
#
set -euo pipefail

if [[ -n "${INSTALL_ENV_FILE:-}" ]]; then
  if [[ ! -f "$INSTALL_ENV_FILE" ]]; then
    printf '[ERROR] INSTALL_ENV_FILE no existe: %s\n' "$INSTALL_ENV_FILE" >&2
    exit 1
  fi
  set -a
  # shellcheck disable=SC1090
  source "$INSTALL_ENV_FILE"
  set +a
  rm -f "$INSTALL_ENV_FILE"
fi

REPO_URL="${REPO_URL:-https://github.com/acarballo/stock-lab.git}"
BRANCH="${BRANCH:-main}"
APP_DIR="${APP_DIR:-/opt/stock-lab}"
APP_USER="${APP_USER:-stocklab}"
DB_MODE="${DB_MODE:-}"
DB_HOST="${DB_HOST:-}"
DB_PORT="${DB_PORT:-3306}"
DB_NAME="${DB_NAME:-stock_lab}"
DB_USER="${DB_USER:-stocklab}"
DB_PASSWORD="${DB_PASSWORD:-}"
DATABASE_URL="${DATABASE_URL:-}"
APP_ENV_FILE="${APP_ENV_FILE:-}"
if [[ -z "$APP_ENV_FILE" && -n "${STOCK_LAB_ENV_FILE:-}" ]]; then
  APP_ENV_FILE="$STOCK_LAB_ENV_FILE"
fi
API_PORT="${API_PORT:-3000}"
FETCH_INTERVAL_MINUTES="${FETCH_INTERVAL_MINUTES:-5}"
SKIP_GIT="${SKIP_GIT:-0}"

if [[ -z "$DB_MODE" ]]; then
  if [[ -n "$APP_ENV_FILE" || -n "$DATABASE_URL" || -n "$DB_HOST" || -n "$DB_PASSWORD" ]]; then
    DB_MODE="external"
  else
    DB_MODE="local"
  fi
fi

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

validate_db_config() {
  if [[ "$DB_MODE" != "local" && "$DB_MODE" != "external" ]]; then
    msg_error "DB_MODE no válido: ${DB_MODE}. Usa local o external."
    exit 1
  fi

  if [[ "$DB_MODE" == "local" ]]; then
    if ! [[ "$DB_NAME" =~ ^[A-Za-z0-9_.-]+$ ]]; then
      msg_error "DB_NAME no válido: ${DB_NAME}"
      exit 1
    fi
    if ! [[ "$DB_USER" =~ ^[A-Za-z0-9_.-]+$ ]]; then
      msg_error "DB_USER no válido: ${DB_USER}"
      exit 1
    fi
    return 0
  fi

  if [[ -n "$APP_ENV_FILE" ]]; then
    if [[ ! -f "$APP_ENV_FILE" || ! -r "$APP_ENV_FILE" ]]; then
      msg_error "APP_ENV_FILE no existe o no se puede leer: ${APP_ENV_FILE}"
      exit 1
    fi
    if ! grep -qE '^[[:space:]]*DATABASE_URL=.+' "$APP_ENV_FILE"; then
      msg_error "El fichero ${APP_ENV_FILE} no contiene DATABASE_URL."
      exit 1
    fi
    return 0
  fi

  if [[ -n "$DATABASE_URL" ]]; then
    return 0
  fi

  if [[ -z "$DB_HOST" || -z "$DB_NAME" || -z "$DB_USER" || -z "$DB_PASSWORD" ]]; then
    msg_error "Para DB_MODE=external indica DATABASE_URL, APP_ENV_FILE o DB_HOST/DB_NAME/DB_USER/DB_PASSWORD."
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

if [[ "${EUID}" -ne 0 ]]; then
  msg_error "Ejecuta este instalador como root."
  exit 1
fi
if [[ ! -f /etc/debian_version ]]; then
  msg_error "Este instalador está pensado para Debian/Ubuntu."
  exit 1
fi

validate_db_config

if [[ "$DB_MODE" == "local" ]]; then
  DB_SUMMARY="local (MariaDB en el contenedor)"
elif [[ -n "$APP_ENV_FILE" ]]; then
  DB_SUMMARY="externa (fichero de entorno)"
elif [[ -n "$DATABASE_URL" ]]; then
  DB_SUMMARY="externa (DATABASE_URL)"
else
  DB_SUMMARY="externa (${DB_HOST}:${DB_PORT}/${DB_NAME})"
fi
if [[ "$API_PORT" != "3000" ]]; then
  msg_warn "API_PORT=${API_PORT}: la plantilla Nginx del deploy apunta a 3000."
fi

export DEBIAN_FRONTEND=noninteractive

header

step "Instalando paquetes del sistema"
apt-get update -qq
PACKAGES=(ca-certificates curl gnupg git nginx openssl mariadb-client gzip)
if [[ "$DB_MODE" == "local" ]]; then
  PACKAGES+=(mariadb-server)
fi
apt-get install -y -qq --no-install-recommends "${PACKAGES[@]}"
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

ENV_FILE="$APP_DIR/backend/.env"

if [[ "$DB_MODE" == "local" ]]; then
  step "Preparando MariaDB"
  systemctl enable --now mariadb
  for _ in $(seq 1 30); do
    if mysqladmin --protocol=socket -uroot ping --silent >/dev/null 2>&1; then break; fi
    sleep 1
  done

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
else
  step "Configurando base de datos externa"

  if [[ -n "$APP_ENV_FILE" ]]; then
    msg_info "Usando fichero de entorno ${APP_ENV_FILE}."
  elif [[ -n "$DATABASE_URL" ]]; then
    msg_info "Usando DATABASE_URL para la conexión externa."
  else
    if node -e '
      const net = require("node:net");
      const host = process.argv[1].replace(/^\[|\]$/g, "");
      const socket = net.connect({ host, port: Number(process.argv[2]) });
      const finish = (code) => {
        socket.destroy();
        process.exit(code);
      };
      socket.setTimeout(5000);
      socket.once("connect", () => finish(0));
      socket.once("error", () => finish(1));
      socket.once("timeout", () => finish(1));
    ' "$DB_HOST" "$DB_PORT"; then
      msg_ok "Conexión TCP con ${DB_HOST}:${DB_PORT} correcta."
    else
      msg_error "No se pudo conectar a ${DB_HOST}:${DB_PORT}. Revisa red y firewall."
      exit 1
    fi

    DB_URL="$(
      # shellcheck disable=SC2016
      DB_HOST="$DB_HOST" DB_PORT="$DB_PORT" DB_NAME="$DB_NAME" \
      DB_USER="$DB_USER" DB_PASSWORD="$DB_PASSWORD" node -e '
        const host = process.env.DB_HOST;
        const formattedHost =
          host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
        const user = encodeURIComponent(process.env.DB_USER);
        const pass = encodeURIComponent(process.env.DB_PASSWORD);
        const name = encodeURIComponent(process.env.DB_NAME);
        console.log(
          `mysql://${user}:${pass}@${formattedHost}:${process.env.DB_PORT}/${name}`,
        );
      '
    )"
    DATABASE_URL="$DB_URL"
  fi

  step "Escribiendo variables de entorno"
  if [[ -n "$APP_ENV_FILE" ]]; then
    if [[ "$APP_ENV_FILE" != "$ENV_FILE" ]]; then
      install -m 0600 -o "$APP_USER" -g "$APP_USER" "$APP_ENV_FILE" "$ENV_FILE"
      rm -f "$APP_ENV_FILE"
    fi
    sed -i 's/\r$//' "$ENV_FILE"
    sed -i -E '/^[[:space:]]*API_PORT=/d; /^[[:space:]]*API_HOST=/d' "$ENV_FILE"
    printf '\n' >> "$ENV_FILE"
    grep -qE '^[[:space:]]*FETCH_INTERVAL_MINUTES=' "$ENV_FILE" ||
      printf 'FETCH_INTERVAL_MINUTES=%s\n' "$FETCH_INTERVAL_MINUTES" >> "$ENV_FILE"
    {
      printf 'API_PORT=%s\n' "$API_PORT"
      printf 'API_HOST=127.0.0.1\n'
    } >> "$ENV_FILE"
    chown "$APP_USER:$APP_USER" "$ENV_FILE"
    chmod 600 "$ENV_FILE"
  else
    {
      printf 'DATABASE_URL="%s"\n' "$DATABASE_URL"
      printf 'FETCH_INTERVAL_MINUTES=%s\n' "$FETCH_INTERVAL_MINUTES"
      printf 'API_PORT=%s\n' "$API_PORT"
      printf 'API_HOST=127.0.0.1\n'
    } > "$ENV_FILE"
    chown "$APP_USER:$APP_USER" "$ENV_FILE"
    chmod 600 "$ENV_FILE"
  fi
  msg_ok "Variables de entorno preparadas."
fi

run_as() {
  local dir="$1"
  local cmd="$2"
  local home
  home="$(getent passwd "$APP_USER" 2>/dev/null | cut -d: -f6)"
  runuser -u "$APP_USER" -- env \
    -u DATABASE_URL -u DB_HOST -u DB_PORT -u DB_NAME -u DB_USER -u DB_PASSWORD \
    -u APP_ENV_FILE -u INSTALL_ENV_FILE -u STOCK_LAB_ENV_FILE \
    HOME="${home:-$APP_DIR}" \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false \
    bash -c "cd '$dir' && $cmd"
}

rm -rf "$APP_DIR/backend/dist" "$APP_DIR/frontend/dist"

step "Instalando y compilando backend"
run_as "$APP_DIR/backend" "npm ci"
if ! run_as "$APP_DIR/backend" "npm run db:push"; then
  msg_error "No se pudo aplicar el esquema. Revisa DATABASE_URL, credenciales, permisos y conectividad con la base de datos."
  exit 1
fi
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
msg_ok "Comandos stock-lab-update, stock-lab-backup y stock-lab-restore instalados."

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
  BD:         ${DB_SUMMARY}
  Actualizar: stock-lab-update
  Backup:     stock-lab-backup
  Restaurar:  stock-lab-restore --latest
  Logs:       journalctl -u stock-lab-api -f
EOF
