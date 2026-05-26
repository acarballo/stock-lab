export const symbolParamSchema = {
  type: "object",
  properties: {
    symbol: { type: "string", description: "Símbolo de la acción (ej: AAPL)" },
  },
  required: ["symbol"],
};

export const dateRangeSchema = {
  type: "object",
  properties: {
    from:  { type: "string", format: "date", description: "Fecha inicio (YYYY-MM-DD)" },
    to:    { type: "string", format: "date", description: "Fecha fin (YYYY-MM-DD)" },
    limit: { type: "number", default: 100, description: "Máximo de resultados" },
  },
};

export const periodTypeSchema = {
  type: "object",
  properties: {
    type: {
      type: "string",
      enum: ["annual", "quarterly", "all"],
      default: "all",
      description: "Tipo de período financiero",
    },
  },
};