import "dotenv/config";
import { logger } from "./utils/logger";
import { startScheduler } from "./scheduler/quoteScheduler";
import { startDividendScheduler } from "./scheduler/dividendScheduler";

logger.info("🚀 Stock Lab arrancando...");
startScheduler();
startDividendScheduler();