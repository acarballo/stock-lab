import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";

const entityBodySchema = {
  type: "object",
  required: ["name"],
  properties: {
    name: {
      type: "string",
      minLength: 1,
      maxLength: 100,
      description: "Nombre de la entidad (ej: Trade Republic)",
    },
  },
} as const;

export async function interestEntityRoutes(app: FastifyInstance) {
  // GET /interest-entities
  app.get(
    "/",
    {
      schema: {
        summary: "Lista las entidades de intereses",
        tags: ["InterestEntities"],
      },
    },
    async () => {
      const rows = await prisma.interestEntity.findMany({
        orderBy: { name: "asc" },
      });

      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        createdAt: row.createdAt,
      }));
    },
  );

  // POST /interest-entities
  app.post(
    "/",
    {
      schema: {
        summary: "Crear una entidad de intereses",
        tags: ["InterestEntities"],
        body: entityBodySchema,
        response: {
          201: { type: "object", additionalProperties: true },
          400: { type: "object", properties: { error: { type: "string" } } },
          409: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const { name } = req.body as { name: string };
      const clean = name.trim();
      if (!clean) {
        return reply.status(400).send({ error: "El nombre de la entidad es obligatorio" });
      }

      const existing = await prisma.interestEntity.findUnique({ where: { name: clean } });
      if (existing) {
        return reply.status(409).send({ error: `La entidad ${clean} ya existe` });
      }

      const created = await prisma.interestEntity.create({ data: { name: clean } });
      return reply.status(201).send({
        id: created.id,
        name: created.name,
        createdAt: created.createdAt,
      });
    },
  );

  // PUT /interest-entities/:id
  app.put(
    "/:id",
    {
      schema: {
        summary: "Editar una entidad de intereses",
        tags: ["InterestEntities"],
        params: {
          type: "object",
          properties: { id: { type: "number" } },
          required: ["id"],
        },
        body: entityBodySchema,
        response: {
          200: { type: "object", additionalProperties: true },
          400: { type: "object", properties: { error: { type: "string" } } },
          404: { type: "object", properties: { error: { type: "string" } } },
          409: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params as { id: number };
      const { name } = req.body as { name: string };
      const entityId = Number(id);
      const clean = name.trim();

      if (!clean) {
        return reply.status(400).send({ error: "El nombre de la entidad es obligatorio" });
      }

      const existing = await prisma.interestEntity.findUnique({ where: { id: entityId } });
      if (!existing) {
        return reply.status(404).send({ error: `Entidad ${entityId} no encontrada` });
      }

      const duplicate = await prisma.interestEntity.findUnique({ where: { name: clean } });
      if (duplicate && duplicate.id !== entityId) {
        return reply.status(409).send({ error: `La entidad ${clean} ya existe` });
      }

      const updated = await prisma.interestEntity.update({
        where: { id: entityId },
        data: { name: clean },
      });
      return {
        id: updated.id,
        name: updated.name,
        createdAt: updated.createdAt,
      };
    },
  );

  // DELETE /interest-entities/:id
  app.delete(
    "/:id",
    {
      schema: {
        summary: "Eliminar una entidad de intereses",
        tags: ["InterestEntities"],
        params: {
          type: "object",
          properties: { id: { type: "number" } },
          required: ["id"],
        },
        response: {
          200: { type: "object", properties: { message: { type: "string" } } },
          404: { type: "object", properties: { error: { type: "string" } } },
          409: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params as { id: number };
      const entityId = Number(id);

      const existing = await prisma.interestEntity.findUnique({ where: { id: entityId } });
      if (!existing) {
        return reply.status(404).send({ error: `Entidad ${entityId} no encontrada` });
      }

      const inUse = await prisma.bankInterest.count({ where: { entityId } });
      if (inUse > 0) {
        return reply.status(409).send({
          error: `No se puede eliminar ${existing.name}: tiene ${inUse} intereses asociados`,
        });
      }

      await prisma.interestEntity.delete({ where: { id: entityId } });
      return { message: `Entidad ${existing.name} eliminada correctamente` };
    },
  );
}
