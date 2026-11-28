# 📈 Stock Lab

Servicio de recopilación y consulta de datos financieros en tiempo real. Monitoriza cotizaciones, dividendos, fundamentales y tipos de cambio de acciones.

## Características

- Recopilación automática de cotizaciones (OHLCV) vía Yahoo Finance
- Historial de dividendos con frecuencia calculada automáticamente
- Perfil de empresa: sector, industria, ratios clave (P/E, beta, market cap)
- Tipo de cambio USD/EUR diario vía Frankfurter API (BCE)
- Gestión de cartera: registro de compras y ventas con P&L en EUR
- API REST documentada con Swagger UI
- Scheduler automático para cada tipo de dato

---

## Requisitos

- [Node.js](https://nodejs.org/) >= 18.18
- [npm](https://www.npmjs.com/) >= 9
- MySQL >= 5.7 (local o Docker)
- TypeScript >= 5.1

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
│   │   ├── services/            # Divisas, frecuencia y almacenamiento diario
│   │   ├── scripts/             # addSymbol, backfill de cotizaciones y dedupe
│   │   └── utils/               # Logger y concurrencia
│   ├── tests/                   # Tests de Vitest
│   └── .env                     # Variables de entorno (no subir a git)
├── frontend/
│   ├── src/                     # React 19 + Vite + Tailwind v4
│   └── tests/                   # Tests de Vitest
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
