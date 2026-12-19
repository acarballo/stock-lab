#!/usr/bin/env bash
#
# Crea un backup comprimido de la base de datos de Stock Lab.
# Uso: stock-lab-backup [--output /ruta/backup.sql.gz] [--keep-days N]
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/mysql-client.sh
source "${SCRIPT_DIR}/lib/mysql-client.sh"

APP_DIR="${APP_DIR:-/opt/stock-lab}"
ENV_FILE="${ENV_FILE:-${APP_DIR}/backend/.env}"
BACKUP_DIR="${BACKUP_DIR:-${APP_DIR}/backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-14}"
OUTPUT=""

msg_info() { printf '[INFO] %s\n' "$*"; }
msg_ok() { printf '[OK] %s\n' "$*"; }
msg_error() { printf '[ERROR] %s\n' "$*" >&2; }

usage() {
  cat <<EOF
Uso: stock-lab-backup [opciones]

Opciones:
  --output RUTA       Fichero de salida (.sql.gz)
  --keep-days N       Borrar backups con más de N días en ${BACKUP_DIR}
                      (0 desactiva la rotación; por defecto ${KEEP_DAYS})
  -h, --help          Mostrar esta ayuda
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --output)
      OUTPUT="${2:-}"
      [[ -n "$OUTPUT" ]] || { msg_error "Falta la ruta para --output"; exit 1; }
      shift 2
      ;;
    --keep-days)
      KEEP_DAYS="${2:-}"
      [[ -n "$KEEP_DAYS" ]] || { msg_error "Falta el número de días para --keep-days"; exit 1; }
      shift 2
      ;;
    -h | --help)
      usage
      exit 0
      ;;
    *)
      msg_error "Opción no válida: $1"
      usage >&2
      exit 1
      ;;
  esac
done

if ! [[ "$KEEP_DAYS" =~ ^[0-9]+$ ]]; then
  msg_error "BACKUP_KEEP_DAYS debe ser un número entero: ${KEEP_DAYS}"
  exit 1
fi

DUMP_BIN="$(find_mysql_dump_bin || true)"
if [[ -z "$DUMP_BIN" ]]; then
  msg_error "No se encontró mariadb-dump ni mysqldump. Instala mariadb-client."
  exit 1
fi
if ! command -v gzip >/dev/null 2>&1; then
  msg_error "No se encontró gzip."
  exit 1
fi

MYSQL_CNF_FILE=""
TMP_FILE=""
cleanup() {
  if [[ -n "${MYSQL_CNF_FILE:-}" ]]; then
    rm -f "$MYSQL_CNF_FILE"
  fi
  if [[ -n "${TMP_FILE:-}" ]]; then
    rm -f "$TMP_FILE"
  fi
}
trap cleanup EXIT

prepare_mysql_client "$ENV_FILE"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR" 2>/dev/null || true

if [[ -z "$OUTPUT" ]]; then
  OUTPUT="${BACKUP_DIR}/stock_lab-$(date +%Y%m%d-%H%M%S).sql.gz"
fi
mkdir -p "$(dirname "$OUTPUT")"

umask 077
TMP_FILE="${OUTPUT}.tmp.$$"

msg_info "Generando backup de la base de datos ${DB_NAME}..."
if ! "$DUMP_BIN" \
  --defaults-extra-file="$MYSQL_CNF_FILE" \
  --single-transaction \
  --quick \
  --skip-lock-tables \
  --no-tablespaces \
  --add-drop-table \
  --default-character-set=utf8mb4 \
  "$DB_NAME" | gzip -9 > "$TMP_FILE"; then
  msg_error "No se pudo generar el backup."
  exit 1
fi

if [[ ! -s "$TMP_FILE" ]]; then
  msg_error "El backup generado está vacío."
  exit 1
fi

mv "$TMP_FILE" "$OUTPUT"
TMP_FILE=""
chmod 600 "$OUTPUT"

if ((KEEP_DAYS > 0)); then
  find "$BACKUP_DIR" -maxdepth 1 -type f -name 'stock_lab-*.sql.gz' \
    -mtime +"$KEEP_DAYS" -delete 2>/dev/null || true
fi

msg_ok "Backup creado: ${OUTPUT}"
msg_info "Tamaño: $(du -h "$OUTPUT" | awk '{print $1}')"
