import "dotenv/config";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { prisma } from "../db/prismaClient";
import { groupByDay } from "../services/quoteStorage";
import { logger } from "../utils/logger";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const symbolArg =
  args.find((value) => value.startsWith("--symbol="))?.slice("--symbol=".length) ??
  args.find((value) => !value.startsWith("--"));

function backupStocks(rows: unknown[]): string {
  const dir = path.resolve("backups");
  mkdirSync(dir, { recursive: true });

  const file = path.join(dir, `stocks-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  const json = JSON.stringify(rows, (_key, value) =>
    typeof value === "bigint" ? value.toString() : value,
  );
  writeFileSync(file, json);

  return file;
}

async function main() {
  let symbols: string[];

  if (symbolArg) {
    symbols = [symbolArg.toUpperCase()];
  } else {
    const rows = await prisma.stock.findMany({
      distinct: ["symbol"],
      select: { symbol: true },
      orderBy: { symbol: "asc" },
    });
    symbols = rows.map((row) => row.symbol);
  }

  if (symbols.length === 0) {
    logger.warn("No hay cotizaciones para deduplicar");
    return;
  }

  if (apply) {
    const all = await prisma.stock.findMany();
    const file = backupStocks(all);
    logger.info(`Backup de ${all.length} filas en ${file}`);
  } else {
    logger.info("Modo dry-run. Usa --apply para escribir cambios.");
  }

  let totalRows = 0;
  let totalRemoved = 0;

  for (const symbol of symbols) {
    const rows = await prisma.stock.findMany({
      where: { symbol },
      orderBy: { timestamp: "asc" },
    });

    const groups = groupByDay(rows);
    const updates: ReturnType<typeof prisma.stock.update>[] = [];
    const removeIds: number[] = [];

    for (const group of groups.values()) {
      if (group.length <= 1) continue;

      const canonical = group[0];
      const latest = group[group.length - 1];

      updates.push(
        prisma.stock.update({
          where: { id: canonical.id },
          data: {
            open: latest.open,
            high: latest.high,
            low: latest.low,
            close: latest.close,
            volume: latest.volume,
          },
        }),
      );

      for (const row of group.slice(1)) {
        removeIds.push(row.id);
      }
    }

    if (apply && updates.length > 0) {
      await prisma.$transaction([
        ...updates,
        prisma.stock.deleteMany({ where: { id: { in: removeIds } } }),
      ]);
    }

    totalRows += rows.length;
    totalRemoved += removeIds.length;

    logger.info(
      `${symbol}: ${rows.length} filas, ${groups.size} días, ${removeIds.length} duplicadas`,
    );
  }

  const verb = apply ? "eliminadas" : "se eliminarían";
  logger.info(
    `Resumen: ${totalRows} filas revisadas, ${totalRemoved} ${verb}. ${apply ? "Aplicado." : "Dry-run."}`,
  );

  await prisma.$disconnect();
}

main().catch(async (err) => {
  logger.error((err as Error).message);
  await prisma.$disconnect();
  process.exit(1);
});
