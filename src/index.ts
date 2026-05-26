import "dotenv/config";
import { logger } from "./utils/logger";
import { startScheduler }           from "./scheduler/quoteScheduler";
import { startDividendScheduler }   from "./scheduler/dividendScheduler";
import { startFinancialsScheduler } from "./scheduler/financialsScheduler";
import { startProfileScheduler }    from "./scheduler/profileScheduler";
import { buildServer }              from "./api/server";

const PORT = parseInt(process.env.API_PORT ?? "3000");

async function main() {
  logger.info("🚀 Stock Lab arrancando...");

  // Schedulers
  startScheduler();
  startDividendScheduler();
  // startFinancialsScheduler();
  startProfileScheduler();

  // API REST
  const server = await buildServer();
  await server.listen({ port: PORT, host: "0.0.0.0" });
  logger.info(`API disponible en http://localhost:${PORT}`);
  logger.info(`Swagger UI en  http://localhost:${PORT}/docs`);
}

main().catch((err) => {
  logger.error(err.message);
  process.exit(1);
});