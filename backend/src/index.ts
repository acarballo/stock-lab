import "dotenv/config";
import { logger } from "./utils/logger";
import { startScheduler } from "./scheduler/quoteScheduler";
import { startDividendScheduler } from "./scheduler/dividendScheduler";
import { startProfileScheduler } from "./scheduler/profileScheduler";
import { startForexScheduler } from "./scheduler/forexScheduler";
import { buildServer } from "./api/server";

const PORT = parseInt(process.env.API_PORT ?? "3000", 10);
const HOST = process.env.API_HOST ?? "0.0.0.0";

async function main() {
  logger.info("🚀 Stock Lab arrancando...");

  // Las cotizaciones arrancan de inmediato; el resto se escalona para no
  // saturar Yahoo Finance con una ráfaga de peticiones al arrancar.
  startScheduler();
  setTimeout(startDividendScheduler, 15_000);
  setTimeout(startProfileScheduler, 30_000);
  await startForexScheduler();

  const server = await buildServer();
  await server.listen({ port: PORT, host: HOST });
  logger.info(`API disponible en http://localhost:${PORT}`);
  logger.info(`Swagger UI en  http://localhost:${PORT}/docs`);
}

main().catch((err) => {
  logger.error(err.message);
  process.exit(1);
});
