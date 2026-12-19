import { AsyncLocalStorage } from "node:async_hooks";
import { prisma } from "../db/prismaClient";
import { logger } from "../utils/logger";
import { retentionCutoff } from "./freshness";
import { isImportsEnabled } from "./importControl";
import { classifyRunStatus, envInt } from "./taskStatus";

export type TaskName = "quotes" | "dividends" | "profiles" | "forex" | "forex-history";
export type TaskTrigger = "boot" | "cron" | "manual";
export type IncidentLevel = "warn" | "error";

export interface TaskResult {
  processed?: number;
  errors?: number;
  message?: string;
}

const runningTasks = new Set<TaskName>();
const runContext = new AsyncLocalStorage<{ runId: number; task: TaskName }>();

export function isTaskRunning(task: TaskName): boolean {
  return runningTasks.has(task);
}

export async function recordIncident(input: {
  task: TaskName;
  message: string;
  symbol?: string | null;
  level?: IncidentLevel;
  runId?: number | null;
}): Promise<void> {
  const store = runContext.getStore();

  try {
    await prisma.syncIncident.create({
      data: {
        task: input.task,
        level: input.level ?? "error",
        symbol: input.symbol ?? null,
        message: input.message.slice(0, 4000),
        runId: input.runId ?? store?.runId ?? null,
      },
    });
  } catch (err) {
    logger.error(`No se pudo guardar la incidencia: ${(err as Error).message}`);
  }
}

export async function runTask(
  task: TaskName,
  trigger: TaskTrigger,
  fn: () => Promise<TaskResult | void>,
): Promise<void> {
  if (!isImportsEnabled()) {
    logger.info(`Importaciones pausadas; se omite la tarea ${task}`);
    return;
  }

  if (runningTasks.has(task)) {
    logger.warn(`La tarea ${task} ya está en curso; se omite este ciclo`);
    return;
  }

  runningTasks.add(task);
  const startedAt = new Date();
  let runId: number | null = null;

  try {
    const run = await prisma.syncRun.create({
      data: { task, trigger, status: "running", startedAt },
      select: { id: true },
    });
    runId = run.id;

    const result = (await runContext.run({ runId: run.id, task }, fn)) ?? {};
    const errors = result.errors ?? 0;
    const processed = result.processed ?? 0;
    const finishedAt = new Date();

    await prisma.syncRun.update({
      where: { id: runId },
      data: {
        status: classifyRunStatus(errors),
        finishedAt,
        durationMs: finishedAt.getTime() - startedAt.getTime(),
        processed,
        errors,
        message: result.message ?? null,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const finishedAt = new Date();

    if (runId !== null) {
      await prisma.syncRun
        .update({
          where: { id: runId },
          data: {
            status: "error",
            finishedAt,
            durationMs: finishedAt.getTime() - startedAt.getTime(),
            message,
          },
        })
        .catch(() => undefined);
    }

    await recordIncident({ task, message, runId });
    logger.error(`Error en la tarea ${task}: ${message}`);
  } finally {
    runningTasks.delete(task);
  }
}

export async function markInterruptedRuns(): Promise<void> {
  try {
    const result = await prisma.syncRun.updateMany({
      where: { status: "running" },
      data: {
        status: "error",
        finishedAt: new Date(),
        message: "Proceso interrumpido por reinicio",
      },
    });
    if (result.count > 0) {
      logger.warn(`Marcadas ${result.count} ejecuciones interrumpidas como error`);
    }
  } catch (err) {
    logger.error(`No se pudieron marcar las ejecuciones interrumpidas: ${(err as Error).message}`);
  }
}

export async function cleanupOldLogs(): Promise<void> {
  const runDays = envInt("SYNC_RUN_RETENTION_DAYS", 7, 1, 365);
  const incidentDays = envInt("SYNC_INCIDENT_RETENTION_DAYS", 30, 1, 3650);

  try {
    await prisma.syncRun.deleteMany({
      where: { startedAt: { lt: retentionCutoff(runDays) } },
    });
    await prisma.syncIncident.deleteMany({
      where: { createdAt: { lt: retentionCutoff(incidentDays) } },
    });
  } catch (err) {
    logger.error(`Error limpiando el histórico de tareas: ${(err as Error).message}`);
  }
}
