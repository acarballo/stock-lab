import { describe, expect, it } from "vitest";
import { describeFetchError } from "../src/utils/fetchError";

describe("describeFetchError", () => {
  it("incluye contexto, HTTP, código y URL en errores de Axios", () => {
    const error = {
      isAxiosError: true,
      message: "Request failed with status code 429",
      code: "ERR_BAD_REQUEST",
      config: {
        method: "get",
        url: "https://query1.finance.yahoo.com/v8/finance/chart/AAPL",
      },
      response: { status: 429 },
    };

    const message = describeFetchError(error, "Yahoo chart AAPL");

    expect(message).toContain("Yahoo chart AAPL");
    expect(message).toContain("HTTP 429");
    expect(message).toContain("ERR_BAD_REQUEST");
    expect(message).toContain("GET https://query1.finance.yahoo.com/v8/finance/chart/AAPL");
    expect(message).toContain("Request failed with status code 429");
  });

  it("formatea errores normales", () => {
    expect(describeFetchError(new Error("boom"), "Yahoo chart MSFT")).toBe(
      "Yahoo chart MSFT: boom",
    );
  });

  it("convierte valores desconocidos a texto", () => {
    expect(describeFetchError("fallo", "Forex USD/EUR")).toBe("Forex USD/EUR: fallo");
  });
});
