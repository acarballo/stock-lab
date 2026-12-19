#!/usr/bin/env bash
#
# Helper para scripts de backup/restore: crea un fichero temporal de opciones
# de cliente MySQL/MariaDB a partir de DATABASE_URL y deja el nombre de la BD
# en DB_NAME. El llamador debe borrar MYSQL_CNF_FILE al terminar.

prepare_mysql_client() {
  local env_file="$1"

  if ! command -v node >/dev/null 2>&1; then
    printf '[ERROR] node no está instalado.\n' >&2
    return 1
  fi

  MYSQL_CNF_FILE="$(mktemp)"
  chmod 600 "$MYSQL_CNF_FILE"

  if ! DB_NAME="$(node - "$env_file" "$MYSQL_CNF_FILE" <<'NODE'
const fs = require("node:fs");

const envFile = process.argv[2];
const outFile = process.argv[3];

function readDatabaseUrl() {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  if (!envFile || !fs.existsSync(envFile)) {
    throw new Error(`No existe el fichero de entorno: ${envFile}`);
  }

  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?DATABASE_URL\s*=\s*(.*?)\s*$/);
    if (!match) continue;

    let value = match[1];
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    return value;
  }

  throw new Error(`No se encontró DATABASE_URL en ${envFile}`);
}

function escapeOption(value) {
  return `"${value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")}"`;
}

try {
  const rawUrl = readDatabaseUrl();
  const url = new URL(rawUrl);

  if (!["mysql:", "mariadb:"].includes(url.protocol)) {
    throw new Error(`Protocolo no soportado en DATABASE_URL: ${url.protocol}`);
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  const port = url.port || "3306";
  const user = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));

  if (!host || !user || !database) {
    throw new Error("DATABASE_URL incompleta: faltan host, usuario o base de datos");
  }

  const content = [
    "[client]",
    `host=${escapeOption(host)}`,
    `port=${port}`,
    `user=${escapeOption(user)}`,
    `password=${escapeOption(password)}`,
    "",
  ].join("\n");

  fs.writeFileSync(outFile, content, { mode: 0o600 });
  process.stdout.write(`${database}\n`);
} catch (err) {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
}
NODE
  )"; then
    rm -f "$MYSQL_CNF_FILE"
    return 1
  fi

  export MYSQL_CNF_FILE DB_NAME
}

find_mysql_dump_bin() {
  if command -v mariadb-dump >/dev/null 2>&1; then
    printf 'mariadb-dump'
  elif command -v mysqldump >/dev/null 2>&1; then
    printf 'mysqldump'
  else
    return 1
  fi
}

find_mysql_client_bin() {
  if command -v mariadb >/dev/null 2>&1; then
    printf 'mariadb'
  elif command -v mysql >/dev/null 2>&1; then
    printf 'mysql'
  else
    return 1
  fi
}
