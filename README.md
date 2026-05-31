# 📈 Stock Lab

Servicio de recopilación y consulta de datos financieros en tiempo real. Monitoriza cotizaciones, dividendos, fundamentales y tipos de cambio de acciones.

## Características

- Recopilación automática de cotizaciones (OHLCV) vía Yahoo Finance
- Historial de dividendos con frecuencia calculada automáticamente
- Datos fundamentales: income statement, balance sheet, cash flow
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

```bash
npm install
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

```bash
npx prisma db push
```

### 6. Generar el cliente de Prisma

```bash
npx prisma generate
```

### 7. Añadir los primeros símbolos a monitorizar

```bash
npm run symbol:add AAPL
npm run symbol:add MSFT
npm run symbol:add GOOGL
npm run symbol:add AMZN
```

Cada comando busca automáticamente el nombre de la empresa en Yahoo Finance y la registra en la base de datos.

### 8. Arrancar el servicio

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
├── prisma/
│   └── schema.prisma            # Esquema de base de datos
├── src/
│   ├── index.ts                 # Entry point
│   ├── api/
│   │   ├── server.ts            # Servidor Fastify
│   │   ├── routes/              # Endpoints REST
│   │   │   ├── symbols.ts       # GET/POST /symbols
│   │   │   ├── quotes.ts        # GET /quotes/:symbol
│   │   │   ├── dividends.ts     # GET /dividends/:symbol
│   │   │   ├── financials.ts    # GET /financials/:symbol
│   │   │   ├── forex.ts         # GET /forex/:base/:quote
│   │   │   ├── positions.ts     # GET/POST /positions
│   │   │   └── dashboard.ts     # GET /dashboard
│   │   └── schemas/             # Schemas de validación
│   ├── db/
│   │   └── prismaClient.ts      # Instancia de Prisma
│   ├── fetchers/                # Lógica de obtención de datos
│   │   ├── yahooFetcher.ts      # Cotizaciones
│   │   ├── dividendFetcher.ts   # Dividendos
│   │   ├── financialsFetcher.ts # Fundamentales
│   │   ├── profileFetcher.ts    # Perfil de empresa y ratios
│   │   └── forexFetcher.ts      # Tipos de cambio
│   ├── scheduler/               # Ejecución periódica
│   │   ├── quoteScheduler.ts    # Cotizaciones (cada N minutos)
│   │   ├── dividendScheduler.ts # Dividendos (diario 06:00)
│   │   ├── financialsScheduler.ts # Fundamentales (semanal dom 07:00)
│   │   ├── profileScheduler.ts  # Perfiles (semanal dom 08:00)
│   │   └── forexScheduler.ts    # Forex (diario 17:00 L-V)
│   ├── scripts/
│   │   └── addSymbol.ts         # CLI para añadir símbolos
│   └── utils/
│       └── logger.ts            # Logger con timestamp
├── .env                         # Variables de entorno (no subir a git)
├── .env.example                 # Plantilla de variables de entorno
├── prisma.config.ts             # Configuración de Prisma 7
└── tsconfig.json
```

---

## Scripts disponibles

| Comando                       | Descripción                                           |
| ----------------------------- | ----------------------------------------------------- |
| `npm run dev`                 | Arranca el servicio en modo desarrollo con hot reload |
| `npm run build`               | Compila TypeScript a JavaScript                       |
| `npm run start`               | Arranca el servicio compilado (producción)            |
| `npm run symbol:add <SYMBOL>` | Añade un símbolo a monitorizar                        |
| `npm run db:push`             | Aplica el schema a la base de datos                   |
| `npm run db:generate`         | Regenera el cliente de Prisma                         |
| `npm run db:studio`           | Abre Prisma Studio (UI de base de datos)              |
| `npm run lint`                | Ejecuta ESLint                                        |
| `npm run lint:fix`            | Corrige errores de ESLint automáticamente             |
| `npm run format`              | Formatea el código con Prettier                       |

---

## API REST

La API está disponible en `http://localhost:3000` y documentada con Swagger UI en `http://localhost:3000/docs`.

### Endpoints principales

| Método | Endpoint              | Descripción                            |
| ------ | --------------------- | -------------------------------------- |
| `GET`  | `/symbols`            | Lista todos los símbolos activos       |
| `POST` | `/symbols`            | Dar de alta un nuevo símbolo           |
| `GET`  | `/symbols/:symbol`    | Detalle completo de un símbolo         |
| `GET`  | `/quotes/:symbol`     | Historial de cotizaciones              |
| `GET`  | `/dividends/:symbol`  | Historial de dividendos                |
| `GET`  | `/financials/:symbol` | Datos fundamentales                    |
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
    "operationCost": 5.00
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
| Fundamentales          | Semanal        | Domingos 07:00         |
| Perfil de empresa      | Semanal        | Domingos 08:00         |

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
| `stocks`         | Historial de cotizaciones OHLCV            |
| `dividends`      | Historial de dividendos                    |
| `financials`     | Fundamentales anuales y trimestrales       |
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
