import Fastify from "fastify";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import { symbolRoutes } from "./routes/symbols";
import { quoteRoutes } from "./routes/quotes";
import { dividendRoutes } from "./routes/dividends";
import { dashboardRoutes } from "./routes/dashboard";
import { forexRoutes } from "./routes/forex";
import { positionRoutes } from "./routes/positions";
import { dividendsReceivedRoutes } from "./routes/dividendsReceived";
import { taxRoutes } from "./routes/tax";
import { forecastRoutes } from "./routes/forecast";
import { interestEntityRoutes } from "./routes/interestEntities";
import { bankInterestRoutes } from "./routes/bankInterests";
import { adminRoutes } from "./routes/admin";
import { prisma } from "../db/prismaClient";

export async function buildServer() {
  const app = Fastify({ logger: false });

  // Swagger
  await app.register(swagger, {
    openapi: {
      info: {
        title: "Stock Lab API",
        description: "API de datos financieros recopilados de Yahoo Finance",
        version: "1.0.0",
      },
    },
  });

  await app.register(swaggerUi, {
    routePrefix: "/docs",
    uiConfig: { docExpansion: "list" },
  });

  // Healthcheck
  app.get(
    "/health",
    {
      schema: {
        summary: "Estado del servicio y de la base de datos",
        tags: ["Health"],
      },
    },
    async (_req, reply) => {
      try {
        await prisma.$queryRaw`SELECT 1`;
        return { status: "ok", db: "ok" };
      } catch {
        return reply.status(503).send({ status: "error", db: "down" });
      }
    },
  );

  // Rutas
  app.register(symbolRoutes, { prefix: "/symbols" });
  app.register(quoteRoutes, { prefix: "/quotes" });
  app.register(dividendRoutes, { prefix: "/dividends" });
  app.register(dashboardRoutes, { prefix: "/dashboard" });
  app.register(forexRoutes, { prefix: "/forex" });
  app.register(positionRoutes, { prefix: "/positions" });
  app.register(dividendsReceivedRoutes, { prefix: "/dividends-received" });
  app.register(taxRoutes, { prefix: "/tax" });
  app.register(forecastRoutes, { prefix: "/forecast" });
  app.register(interestEntityRoutes, { prefix: "/interest-entities" });
  app.register(bankInterestRoutes, { prefix: "/bank-interests" });
  app.register(adminRoutes, { prefix: "/admin" });

  return app;
}
