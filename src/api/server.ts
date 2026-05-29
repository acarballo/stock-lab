import Fastify from "fastify";
import swagger from "@fastify/swagger";
import swaggerUi from "@fastify/swagger-ui";
import { symbolRoutes } from "./routes/symbols";
import { quoteRoutes } from "./routes/quotes";
import { dividendRoutes } from "./routes/dividends";
import { financialRoutes } from "./routes/financials";
import { dashboardRoutes } from "./routes/dashboard";
import { forexRoutes } from "./routes/forex";
import { positionRoutes } from "./routes/positions";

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

  // Rutas
  app.register(symbolRoutes, { prefix: "/symbols" });
  app.register(quoteRoutes, { prefix: "/quotes" });
  app.register(dividendRoutes, { prefix: "/dividends" });
  app.register(financialRoutes, { prefix: "/financials" });
  app.register(dashboardRoutes, { prefix: "/dashboard" });
  app.register(forexRoutes, { prefix: "/forex" });
  app.register(positionRoutes, { prefix: "/positions" });

  return app;
}
