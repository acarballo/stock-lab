import { FastifyInstance } from "fastify";
import { prisma } from "../../db/prismaClient";
import type { BankInterest } from "../../generated/prisma/client.js";

interface BankInterestBody {
  entityId: number;
  accrualDate: string;
  paymentDate: string;
  grossAmountEur: number;
  withheldEur: number;
  netAmountEur: number;
  notes?: string;
}

const bankInterestBodySchema = {
  type: "object",
  required: [
    "entityId",
    "accrualDate",
    "paymentDate",
    "grossAmountEur",
    "withheldEur",
    "netAmountEur",
  ],
  properties: {
    entityId: {
      type: "integer",
      minimum: 1,
      description: "ID de la entidad",
    },
    accrualDate: {
      type: "string",
      format: "date",
      description: "Fecha de devengo (YYYY-MM-DD)",
    },
    paymentDate: {
      type: "string",
      format: "date",
      description: "Fecha de pago (YYYY-MM-DD)",
    },
    grossAmountEur: {
      type: "number",
      minimum: 0,
      description: "Importe bruto en EUR",
    },
    withheldEur: {
      type: "number",
      minimum: 0,
      description: "IRPF retenido en EUR",
    },
    netAmountEur: {
      type: "number",
      minimum: 0,
      description: "Cantidad cobrada en EUR",
    },
    notes: { type: "string", maxLength: 500, description: "Notas opcionales" },
  },
} as const;

type BankInterestWithEntity = BankInterest & { entity: { name: string } };

function mapBankInterest(row: BankInterestWithEntity) {
  return {
    id: row.id,
    entityId: row.entityId,
    entityName: row.entity.name,
    accrualDate: row.accrualDate,
    paymentDate: row.paymentDate,
    grossAmountEur: Number(row.grossAmountEur),
    withheldEur: Number(row.withheldEur),
    netAmountEur: Number(row.netAmountEur),
    notes: row.notes,
    createdAt: row.createdAt,
  };
}

function cleanOptional(value: string | undefined): string | null {
  const clean = value?.trim();
  return clean ? clean : null;
}

export async function bankInterestRoutes(app: FastifyInstance) {
  // GET /bank-interests
  app.get(
    "/",
    {
      schema: {
        summary: "Lista los intereses bancarios cobrados",
        tags: ["BankInterests"],
      },
    },
    async () => {
      const rows = await prisma.bankInterest.findMany({
        include: { entity: { select: { name: true } } },
        orderBy: [{ accrualDate: "desc" }, { id: "desc" }],
      });

      return rows.map(mapBankInterest);
    },
  );

  // POST /bank-interests
  app.post(
    "/",
    {
      schema: {
        summary: "Registrar un interés bancario cobrado",
        tags: ["BankInterests"],
        body: bankInterestBodySchema,
        response: {
          201: { type: "object", additionalProperties: true },
          400: { type: "object", properties: { error: { type: "string" } } },
          404: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const body = req.body as BankInterestBody;
      const entityId = Number(body.entityId);

      const entity = await prisma.interestEntity.findUnique({ where: { id: entityId } });
      if (!entity) {
        return reply.status(404).send({ error: `La entidad ${entityId} no existe` });
      }

      const created = await prisma.bankInterest.create({
        data: {
          entityId,
          accrualDate: new Date(body.accrualDate),
          paymentDate: new Date(body.paymentDate),
          grossAmountEur: body.grossAmountEur,
          withheldEur: body.withheldEur,
          netAmountEur: body.netAmountEur,
          notes: cleanOptional(body.notes),
        },
        include: { entity: { select: { name: true } } },
      });

      return reply.status(201).send(mapBankInterest(created));
    },
  );

  // PUT /bank-interests/:id
  app.put(
    "/:id",
    {
      schema: {
        summary: "Editar un interés bancario cobrado",
        tags: ["BankInterests"],
        params: {
          type: "object",
          properties: { id: { type: "number" } },
          required: ["id"],
        },
        body: bankInterestBodySchema,
        response: {
          200: { type: "object", additionalProperties: true },
          400: { type: "object", properties: { error: { type: "string" } } },
          404: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params as { id: number };
      const body = req.body as BankInterestBody;
      const interestId = Number(id);
      const entityId = Number(body.entityId);

      const existing = await prisma.bankInterest.findUnique({ where: { id: interestId } });
      if (!existing) {
        return reply.status(404).send({ error: `Interés ${interestId} no encontrado` });
      }

      const entity = await prisma.interestEntity.findUnique({ where: { id: entityId } });
      if (!entity) {
        return reply.status(404).send({ error: `La entidad ${entityId} no existe` });
      }

      const updated = await prisma.bankInterest.update({
        where: { id: interestId },
        data: {
          entityId,
          accrualDate: new Date(body.accrualDate),
          paymentDate: new Date(body.paymentDate),
          grossAmountEur: body.grossAmountEur,
          withheldEur: body.withheldEur,
          netAmountEur: body.netAmountEur,
          notes: cleanOptional(body.notes),
        },
        include: { entity: { select: { name: true } } },
      });

      return mapBankInterest(updated);
    },
  );

  // DELETE /bank-interests/:id
  app.delete(
    "/:id",
    {
      schema: {
        summary: "Eliminar un interés bancario cobrado",
        tags: ["BankInterests"],
        params: {
          type: "object",
          properties: { id: { type: "number" } },
          required: ["id"],
        },
        response: {
          200: { type: "object", properties: { message: { type: "string" } } },
          404: { type: "object", properties: { error: { type: "string" } } },
        },
      },
    },
    async (req, reply) => {
      const { id } = req.params as { id: number };
      const interestId = Number(id);

      const existing = await prisma.bankInterest.findUnique({ where: { id: interestId } });
      if (!existing) {
        return reply.status(404).send({ error: `Interés ${interestId} no encontrado` });
      }

      await prisma.bankInterest.delete({ where: { id: interestId } });
      return { message: `Interés ${interestId} eliminado correctamente` };
    },
  );
}
