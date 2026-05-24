import "dotenv/config";
import { startScheduler } from "./scheduler";
import { logger } from "./utils/logger";

logger.info("🚀 Stock Lab arrancando...");
startScheduler();