import "dotenv/config";
import { logger } from "./utils/logger";
import { startScheduler } from "./scheduler/quoteScheduler";
import { startDividendScheduler } from "./scheduler/dividendScheduler";
import { startFinancialsScheduler } from "./scheduler/financialsScheduler";
import { startProfileScheduler } from "./scheduler/profileScheduler";

logger.info("🚀 Stock Lab arrancando...");
startScheduler();
startDividendScheduler();
// startFinancialsScheduler();
startProfileScheduler();