import { describe, expect, it } from "vitest";
import { mapWithConcurrency } from "../src/utils/concurrency";

describe("mapWithConcurrency", () => {
  it("preserva el orden de los resultados", async () => {
    const result = await mapWithConcurrency([3, 1, 2], 2, async (n) => {
      await new Promise((resolve) => setTimeout(resolve, n * 5));
      return n * 10;
    });

    expect(result).toEqual([30, 10, 20]);
  });

  it("no supera el límite de tareas simultáneas", async () => {
    let active = 0;
    let maxActive = 0;

    await mapWithConcurrency(Array.from({ length: 10 }, (_, i) => i), 3, async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise((resolve) => setTimeout(resolve, 5));
      active -= 1;
    });

    expect(maxActive).toBeLessThanOrEqual(3);
  });

  it("acepta listas vacías", async () => {
    await expect(mapWithConcurrency([], 4, async (n) => n)).resolves.toEqual([]);
  });
});
