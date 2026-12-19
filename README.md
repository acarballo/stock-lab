# 📈 Stock Lab

Servicio de recopilación y consulta de datos financieros en tiempo real. Monitoriza cotizaciones, dividendos, fundamentales y tipos de cambio de acciones.

## Características

- Recopilación automática de cotizaciones (OHLCV) vía Yahoo Finance
- Historial de dividendos con frecuencia calculada automáticamente
- Perfil de empresa: sector, industria, ratios clave (P/E, beta, market cap)
- PER trailing y forward calculados con el último precio y el EPS de Yahoo
- Tipo de cambio USD/EUR diario vía Frankfurter API (BCE)
- Gestión de cartera: registro de compras y ventas con P&L en EUR
- API REST documentada con Swagger UI
- Scheduler automático para cada tipo de dato

---

## Requisitos

- [Node.js](https://nodejs.org/) >= 20.19 (recomendado 22)
- [npm](https://www.npmjs.com/) >= 10
- MySQL >= 5.7 (local o Docker; el deploy usa MariaDB)
- TypeScript >= 6

---

## Instalación

### 1. Clonar el repositorio

```bash
git clone https://github.com/acarballo/stock-lab.git
cd stock-lab
```

### 2. Instalar dependencias

Hay dos proyectos independientes (`backend/` y `frontend/`), cada uno con su propio lockfile:

```bash
npm install                 # raíz: solo instala concurrently
npm install --prefix backend
npm install --prefix frontend
```

### 3. Configurar variables de entorno

Copia el fichero de ejemplo y edítalo con tus datos:

```bash
cp .env.example .env
```

Edita `.env`:

```env
DATABASE_URL="mysql://USUARIO:PASSWORD@127.0.0.1:3306/stock_lab"
FETCH_INTERVAL_MINUTES=5
API_PORT=3000
API_HOST=0.0.0.0
```

> **Nota:** Usa `127.0.0.1` en lugar de `localhost` para evitar problemas de resolución de host con MySQL.

### 4. Crear la base de datos en MySQL

Conéctate a MySQL con un usuario administrador y ejecuta:

```sql
CREATE DATABASE stock_lab CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Asegúrate de que el usuario del `.env` tiene permisos suficientes:

```sql
GRANT ALL PRIVILEGES ON stock_lab.* TO 'TU_USUARIO'@'%';
GRANT CREATE ON *.* TO 'TU_USUARIO'@'%';
FLUSH PRIVILEGES;
```

### 5. Aplicar el esquema de base de datos

Desde `backend/`:

```bash
npm run db:push
```

Esto ejecuta `prisma db push` y `prisma generate`.

### 6. Añadir los primeros símbolos a monitorizar

Desde `backend/`:

```bash
npm run symbol:add AAPL
npm run symbol:add MSFT
npm run symbol:add GOOGL
npm run symbol:add AMZN
```

Cada comando busca automáticamente el nombre de la empresa en Yahoo Finance y la registra en la base de datos.

### 7. Arrancar el servicio

Desde la raíz (levanta backend y frontend a la vez):

```bash
npm run dev
```

Deberías ver en consola:

```
[INFO] 🚀 Stock Lab arrancando...
[INFO] Iniciando recolección para: AAPL, MSFT, GOOGL, AMZN
[INFO] ✓ AAPL → close: 189.43
[INFO] API disponible en http://localhost:3000
[INFO] Swagger UI en  http://localhost:3000/docs
```

---

## Estructura del proyecto

```
stock-lab/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma        # Esquema de base de datos
│   ├── prisma.config.ts         # Configuración de Prisma 7
│   ├── src/
│   │   ├── index.ts             # Entry point y schedulers
│   │   ├── api/
│   │   │   ├── server.ts        # Servidor Fastify
│   │   │   ├── routes/          # Endpoints REST (se registran en server.ts)
│   │   │   └── schemas/         # Schemas de validación
│   │   ├── db/prismaClient.ts   # Instancia de Prisma (adapter MariaDB)
│   │   ├── fetchers/            # Yahoo Finance y Frankfurter
│   │   ├── scheduler/           # Ejecución periódica
│   │   ├── services/            # Divisas, tareas, frescura y almacenamiento
│   │   ├── scripts/             # addSymbol, backfill de cotizaciones y dedupe
│   │   └── utils/               # Logger y concurrencia
│   ├── tests/                   # Tests de Vitest
│   └── .env                     # Variables de entorno (no subir a git)
├── frontend/
│   ├── src/                     # React 19 + Vite + Tailwind v4
│   └── tests/                   # Tests de Vitest
├── deploy/
│   ├── proxmox/stock-lab.sh     # Crea el LXC en Proxmox e instala
│   ├── install.sh               # Instalador interno (Debian 13/12)
│   ├── update.sh                # Actualiza una instalación existente
│   ├── nginx/                   # Configuración de Nginx
│   └── systemd/                 # Servicio systemd del API
└── package.json                 # Scripts para levantar ambos proyectos
```

---

## Scripts disponibles

Salvo `npm run dev` en la raíz, los comandos se ejecutan dentro de `backend/`.

| Comando                       | Descripción                                           |
| ----------------------------- | ----------------------------------------------------- |
| `npm run dev`                 | Arranca el servicio en modo desarrollo con hot reload |
| `npm run build`               | Compila TypeScript a `dist/`                          |
| `npm run start`               | Arranca el servicio compilado (`dist/src/index.js`)   |
| `npm run typecheck`           | Comprueba tipos sin emitir                            |
| `npm test`                    | Ejecuta los tests de Vitest                           |
| `npm run symbol:add <SYMBOL>` | Añade un símbolo y descarga su histórico diario       |
| `npm run quotes:backfill [-- --symbol=AAPL] [-- --range=1y]` | Rellena el histórico diario de cotizaciones |
| `npm run db:dedupe-quotes [-- --apply] [-- --symbol=AAPL]`   | Deja una fila por símbolo y día (dry-run por defecto) |
| `npm run db:push`             | Aplica el schema y regenera el cliente de Prisma      |
| `npm run db:generate`         | Regenera el cliente de Prisma                         |
| `npm run db:studio`           | Abre Prisma Studio (UI de base de datos)              |
| `npm run lint`                | Ejecuta ESLint                                        |
| `npm run lint:fix`            | Corrige errores de ESLint automáticamente             |
| `npm run format`              | Formatea el código con Prettier                       |
| `npm run format:check`        | Verifica el formato sin escribir                      |

### Frontend

Desde `frontend/` o con `npm run dev:frontend` en la raíz. Vite sirve en
`http://localhost:5173` y redirige `/api` al backend en `:3000` (eliminando el
prefijo).

| Comando             | Descripción                        |
| ------------------- | ---------------------------------- |
| `npm run dev`       | Servidor de desarrollo Vite        |
| `npm run typecheck` | Comprueba tipos                    |
| `npm test`          | Tests de Vitest                    |
| `npm run lint`      | Ejecuta ESLint                     |
| `npm run format`    | Formatea con Prettier              |
| `npm run build`     | Build de producción en `dist/`     |

---

## API REST

La API está disponible en `http://localhost:3000` y documentada con Swagger UI en `http://localhost:3000/docs`.

### Endpoints principales

| Método | Endpoint              | Descripción                            |
| ------ | --------------------- | -------------------------------------- |
| `GET`  | `/health`             | Estado del servicio y de la base de datos |
| `GET`  | `/symbols`            | Lista todos los símbolos activos       |
| `POST` | `/symbols`            | Dar de alta un nuevo símbolo           |
| `GET`  | `/symbols/:symbol`    | Detalle completo de un símbolo         |
| `GET`  | `/quotes/:symbol`     | Historial de cotizaciones              |
| `GET`  | `/dividends/:symbol`  | Historial de dividendos                |
| `GET`  | `/forex/:base/:quote` | Historial de tipo de cambio            |
| `GET`  | `/positions`          | Lista todas las operaciones de cartera |
| `POST` | `/positions`          | Registrar una compra o venta           |
| `PUT`  | `/positions/:id`      | Editar una compra o venta              |
| `GET`  | `/positions/summary`  | Resumen de cartera con P&L             |
| `GET`  | `/dashboard`          | Vista general de todos los símbolos    |

### Ejemplos de uso

```bash
# Añadir un símbolo
curl -X POST http://localhost:3000/symbols \
  -H "Content-Type: application/json" \
  -d '{"symbol": "TSLA"}'

# Ver cotizaciones recientes de Apple
curl "http://localhost:3000/quotes/AAPL?limit=10"

# Ver tipo de cambio USD/EUR
curl "http://localhost:3000/forex/USD/EUR?limit=30"

# Registrar una compra
curl -X POST http://localhost:3000/positions \
  -H "Content-Type: application/json" \
  -d '{
    "symbol": "AAPL",
    "type": "BUY",
    "purchaseDate": "2024-03-15",
    "shares": 10,
    "pricePerShare": 172.50,
    "amountEur": 1590.20,
    "operationCost": 1.00
  }'

# Ver resumen de cartera con P&L
curl http://localhost:3000/positions/summary
```

---

## Frecuencia de actualización

| Dato                   | Frecuencia     | Hora                   |
| ---------------------- | -------------- | ---------------------- |
| Cotizaciones (OHLCV)   | Cada N minutos | Configurable en `.env` |
| Dividendos             | Diario         | 06:00                  |
| Tipo de cambio USD/EUR | Diario (L-V)   | 17:00                  |
| Perfil de empresa      | Semanal        | Domingos 08:00         |

### Divisas

- La página **Divisas** permite elegir entre los pares almacenados (`USD/EUR`,
  `GBP/EUR`, etc.).
- El scheduler añade automáticamente un par `<divisa>/EUR` por cada divisa
  presente en `symbols`; no hay que registrar monedas a mano.
- Al dar de alta un símbolo se refresca su par contra EUR en segundo plano.
- Yahoo devuelve `GBp` para peniques; se normaliza a `GBX` para convertir a EUR
  y para mostrarlo como `p` en el frontal.

### Valoración

- El Dashboard y la ficha de cada acción muestran **PER trailing** y **PER
  forward**.
- Se calculan con el último cierre y el EPS de Yahoo (`trailingEps` y
  `forwardEps`). Si el EPS no es positivo se muestra `—`.
- Si Yahoo no da EPS, se usa su ratio (`trailingPE`/`forwardPE`) como respaldo.
- En acciones denominadas en peniques (`GBp`) el precio se normaliza a libras
  antes de dividir por el EPS.

### Almacenamiento de cotizaciones

- `stocks` guarda **una única fila por símbolo y día de mercado** (OHLCV). El
  scheduler actualiza esa fila en cada sondeo; no se acumulan filas cada N
  minutos.
- Al dar de alta un símbolo se descarga en segundo plano su histórico diario de
  1 año para que la gráfica tenga datos desde el primer momento.
- Para normalizar datos antiguos: primero `npm run db:dedupe-quotes` (dry-run) y
  `npm run db:dedupe-quotes -- --apply` para agrupar las filas intradía, y
  después `npm run quotes:backfill` para sobrescribir cada día con el OHLCV
  diario definitivo de Yahoo. El dedupe guarda un backup JSON en
  `backend/backups/` (ignorado por git).

---

## Base de datos

Para explorar los datos visualmente puedes usar **Prisma Studio**:

```bash
npm run db:studio
```

O conectarte directamente con cualquier cliente MySQL (HeidiSQL, DBeaver, TablePlus) usando las credenciales del `.env`.

### Tablas principales

| Tabla            | Descripción                                |
| ---------------- | ------------------------------------------ |
| `symbols`        | Símbolos monitorizados con perfil y ratios |
| `stocks`         | Cotizaciones OHLCV diarias (una fila/día)  |
| `dividends`      | Historial de dividendos                    |
| `exchange_rates` | Tipos de cambio diarios                    |
| `positions`      | Operaciones de cartera (compras y ventas)  |

---

## Administración

La ruta `/admin` del frontend muestra:

- Estado del API, la base de datos y las tareas programadas (última ejecución,
  duración, procesados, errores y próxima ejecución).
- Frescura por símbolo: última cotización, último dividendo, perfil actualizado
  y estado `ok`/`stale`/`sin datos`.
- Historial reciente de ejecuciones e incidencias con el error original de
  Yahoo Finance o Frankfurter. Cada ejecución se puede desplegar para ver las
  incidencias asociadas y la llamada exacta que falló (HTTP, código y URL).

Endpoints:

| Método | Endpoint | Descripción |
| --- | --- | --- |
| `GET` | `/admin/overview` | Estado del sistema y de las tareas |
| `GET` | `/admin/freshness` | Frescura de datos por símbolo |
| `GET` | `/admin/runs` | Historial de ejecuciones |
| `GET` | `/admin/incidents` | Incidencias recientes |

Las ejecuciones se guardan en `sync_runs` y los errores en `sync_incidents`.
La retención se configura con `SYNC_RUN_RETENTION_DAYS` (7 por defecto) y
`SYNC_INCIDENT_RETENTION_DAYS` (30). Los umbrales de frescura son
`QUOTE_STALE_DAYS` (5) y `PROFILE_STALE_DAYS` (10).

No hay autenticación en `/admin`: está pensado para LAN o acceso por VPN.

---

## Deploy en Proxmox LXC

Requisitos: Proxmox VE 8+, acceso root al host, conexión a internet y una
plantilla Debian 13/12 (el script la descarga si no existe).

Instalación interactiva, desde el host Proxmox:

```bash
bash -c "$(curl -fsSL https://raw.githubusercontent.com/acarballo/stock-lab/main/deploy/proxmox/stock-lab.sh)"
```

El menú permite elegir instalación recomendada, conectar a una base de datos
externa o configuración avanzada: versión de Debian, storage del contenedor y
de plantillas, CTID, hostname, CPU, RAM, disco, bridge, repositorio, red (DHCP o
IP estática) y modo de base de datos.

Para automatizar sin preguntas:

```bash
STOCK_LAB_MODE=noninteractive \
CTID=200 CT_HOSTNAME=stock-lab \
CT_CORES=2 CT_RAM=2048 CT_DISK=8 \
CT_STORAGE=local-lvm CT_BRIDGE=vmbr0 CT_IP=dhcp \
bash -c "$(curl -fsSL https://raw.githubusercontent.com/acarballo/stock-lab/main/deploy/proxmox/stock-lab.sh)"
```

Con IP estática:

```bash
CT_IP=192.168.1.50/24 CT_GATEWAY=192.168.1.1 \
bash -c "$(curl -fsSL https://raw.githubusercontent.com/acarballo/stock-lab/main/deploy/proxmox/stock-lab.sh)"
```

Con una base de datos externa ya creada:

```bash
STOCK_LAB_MODE=noninteractive DB_MODE=external \
DB_HOST=db.example.com DB_PORT=3306 DB_NAME=stock_lab \
DB_USER=stocklab DB_PASSWORD='...' \
CTID=200 CT_HOSTNAME=stock-lab CT_IP=dhcp \
bash -c "$(curl -fsSL https://raw.githubusercontent.com/acarballo/stock-lab/main/deploy/proxmox/stock-lab.sh)"
```

Para no pasar la contraseña por línea de comandos, usa un fichero `.env` del
host Proxmox (ver [Base de datos externa](#base-de-datos-externa)).

Variables principales:

| Variable | Por defecto | Descripción |
| --- | --- | --- |
| `STOCK_LAB_MODE` | `interactive` | `interactive`, `default`, `external`, `advanced` o `noninteractive` |
| `CTID` | siguiente libre | ID del contenedor |
| `CT_HOSTNAME` | `stock-lab` | Hostname del CT |
| `CT_CORES` / `CT_RAM` / `CT_DISK` | `2` / `2048` / `8` | CPU, RAM (MB) y disco (GB) |
| `CT_STORAGE` | `local-lvm` | Storage del contenedor |
| `CT_TEMPLATE_STORAGE` | `local` | Storage de plantillas |
| `CT_BRIDGE` | `vmbr0` | Bridge de red |
| `CT_IP` | `dhcp` | IP o `dhcp` |
| `CT_GATEWAY` | vacío | Gateway si la IP es estática |
| `DEBIAN_MAJOR` | `13` | `13` o `12` |
| `ROOT_PASSWORD` | aleatoria | Contraseña root del CT |
| `REPO_URL` / `REPO_REF` | repo oficial / `main` | Fork o rama alternativa |
| `DB_MODE` | `local` | `local` (MariaDB en el CT) o `external` (se infiere si hay `DATABASE_URL`, `STOCK_LAB_ENV_FILE`, `DB_HOST` o `DB_PASSWORD`) |
| `DB_HOST` / `DB_PORT` | vacío / `3306` | Servidor y puerto de la base externa |
| `DB_NAME` / `DB_USER` | `stock_lab` / `stocklab` | Base de datos y usuario externos |
| `DB_PASSWORD` | vacío | Contraseña del usuario externo |
| `DATABASE_URL` | vacío | Override avanzado de la conexión |
| `STOCK_LAB_ENV_FILE` | vacío | `.env` del host con `DATABASE_URL` |

Se mantienen como alias los nombres antiguos `CORES`, `RAM`, `DISK`, `STORAGE`,
`BRIDGE`, `TEMPLATE_STORAGE`, `IP` y `GATEWAY`.

El script clona el repositorio dentro del CT (`/opt/stock-lab`) y ejecuta el
instalador local para que código e instalador sean la misma versión. Deja:

- Debian 13/12, Node.js 22, MariaDB (solo en modo local) y Nginx.
- Base de datos `stock_lab` con usuario propio y contraseña aleatoria en
  `/opt/stock-lab/backend/.env` (permisos `600`), o la conexión externa
  indicada por `DATABASE_URL`/`STOCK_LAB_ENV_FILE`.
- Backend compilado como servicio systemd `stock-lab-api`.
- Frontend compilado servido por Nginx, con `/api` redirigido a Fastify.
- Comando `stock-lab-update` para actualizar.

En modo externo el instalador no instala MariaDB; valida la configuración (y la
conexión TCP si usas `DB_HOST`/`DB_PORT`), escribe el `.env` y aplica el esquema
con `prisma db push`.

Al terminar se muestra la IP, la contraseña root y las URLs:

- Web: `http://<ip>/`
- Health: `http://<ip>/health`
- Swagger: `http://<ip>/docs`

No hay TLS por defecto. Si se va a exponer fuera de la LAN, ponlo detrás de un
proxy con HTTPS o accede por VPN.

### Base de datos externa

La base de datos y el usuario deben existir antes de instalar. El usuario
necesita permisos para crear y modificar tablas (`CREATE`, `ALTER`, `INDEX`,
`REFERENCES`, etc.), porque el instalador ejecuta `prisma db push`.

Puedes indicar la conexión de tres formas:

1. `STOCK_LAB_ENV_FILE=/ruta/stock-lab.env` (recomendado): fichero en el host
   Proxmox con `DATABASE_URL` y, opcionalmente, el resto de variables.
2. `DATABASE_URL="mysql://..."`.
3. `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` y `DB_PASSWORD`.

Ejemplo de fichero:

```dotenv
DATABASE_URL="mysql://stocklab:contraseña@db.example.com:3306/stock_lab"
FETCH_INTERVAL_MINUTES=15
API_PORT=3000
API_HOST=127.0.0.1
```

El script envía el fichero al CT, el instalador lo copia a
`/opt/stock-lab/backend/.env` con permisos `600` y borra la copia temporal de
`/root`. El instalador conserva `DATABASE_URL` y el resto de variables, pero
normaliza `API_PORT` (3000 por defecto) y `API_HOST=127.0.0.1` para que encajen
con Nginx y systemd.

No hay campos de SSL en el menú. Si tu servidor lo exige, usa `DATABASE_URL`
con los parámetros de tu proveedor; ten en cuenta que el adaptador MariaDB y la
CLI de Prisma pueden esperar nombres distintos (`ssl=true` frente a
`sslmode`/`sslaccept`), así que conviene probarlo en un CT de staging.

### Actualizar

Desde el host Proxmox:

```bash
pct exec <CTID> -- stock-lab-update
```

O dentro del contenedor:

```bash
stock-lab-update
# equivalente a:
bash /opt/stock-lab/deploy/update.sh
```

### Logs y backup

```bash
pct exec <CTID> -- journalctl -u stock-lab-api -f
```

Crear un backup manual (funciona con MariaDB local y externa si el CT tiene
`mariadb-client`):

```bash
pct exec <CTID> -- stock-lab-backup
# Opcional: ruta y retención
pct exec <CTID> -- stock-lab-backup --output /ruta/stock_lab.sql.gz --keep-days 30
```

Los backups se guardan por defecto en `/opt/stock-lab/backups/` (configurable con
`BACKUP_DIR`), con permisos `600` y retención de 14 días (`BACKUP_KEEP_DAYS`). El
script lee `DATABASE_URL` de `/opt/stock-lab/backend/.env` sin mostrar la
contraseña.

Restaurar:

```bash
# Pausa importaciones, detiene el API, restaura y lo vuelve a arrancar
pct exec <CTID> -- stock-lab-restore --latest

# O un fichero concreto
pct exec <CTID> -- stock-lab-restore /opt/stock-lab/backups/stock_lab-20261219-033000.sql.gz

# Sin confirmación interactiva
pct exec <CTID> -- stock-lab-restore --latest --yes
```

`stock-lab-restore` deja las importaciones pausadas para que compruebes los
datos antes de reanudarlas desde Administración. Si usas una base externa, el
backup conecta con `DATABASE_URL` desde el CT (necesita `mariadb-client` y
acceso de red); también puedes usar las herramientas o snapshots de tu
proveedor.

### Desinstalar

```bash
pct stop <CTID> && pct destroy <CTID>
```

El instalador también se puede ejecutar manualmente como root en una VM o
servidor Debian 13/12:

```bash
DB_MODE=local bash deploy/install.sh

DB_MODE=external STOCK_LAB_ENV_FILE=/root/stock-lab.env bash deploy/install.sh
```

---

## Fuentes de datos

| Dato                      | Fuente                                       | Coste    |
| ------------------------- | -------------------------------------------- | -------- |
| Cotizaciones y dividendos | Yahoo Finance                                | Gratuito |
| Perfil y ratios           | Yahoo Finance (`yahoo-finance2`)             | Gratuito |
| Tipos de cambio           | [Frankfurter](https://frankfurter.dev) (BCE) | Gratuito |

---

## Solución de problemas

**Error de conexión a MySQL**
Comprueba que la URL en `.env` usa `127.0.0.1` en lugar de `localhost` y que el usuario tiene los permisos necesarios.

**`Cannot find module generated/prisma/client`**
Ejecuta `npx prisma generate` para regenerar el cliente.

**Datos de cotización vacíos**
Yahoo Finance puede bloquear peticiones puntualmente. El servicio reintentará automáticamente en el siguiente ciclo.

**El tipo de cambio no se actualiza**
Frankfurter publica los datos del BCE alrededor de las 16:00 CET. El scheduler corre a las 17:00 para asegurarse de que los datos estén disponibles.

---

## Licencia

MIT
