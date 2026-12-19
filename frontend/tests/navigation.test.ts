import { describe, expect, it } from "vitest";
import { ADMIN_LINK, getActiveLocation, NAV_SECTIONS } from "../src/lib/navigation";

describe("getActiveLocation", () => {
  it("asigna la home a Mercado / Acciones", () => {
    expect(getActiveLocation("/")).toEqual({ section: "market", itemTo: "/" });
  });

  it("asigna la ficha de símbolo a Mercado / Acciones", () => {
    expect(getActiveLocation("/symbol/AAPL")).toEqual({ section: "market", itemTo: "/" });
  });

  it("asigna forex a Mercado / Divisas", () => {
    expect(getActiveLocation("/forex")).toEqual({ section: "market", itemTo: "/forex" });
  });

  it("asigna cartera a Cartera / Posiciones", () => {
    expect(getActiveLocation("/portfolio")).toEqual({
      section: "portfolio",
      itemTo: "/portfolio",
    });
  });

  it("asigna dividendos cobrados a Cartera", () => {
    expect(getActiveLocation("/dividends-received")).toEqual({
      section: "portfolio",
      itemTo: "/dividends-received",
    });
  });

  it("asigna intereses a Cartera", () => {
    expect(getActiveLocation("/interests")).toEqual({ section: "portfolio", itemTo: "/interests" });
  });

  it("asigna calendario a Cartera", () => {
    expect(getActiveLocation("/dividend-calendar")).toEqual({
      section: "portfolio",
      itemTo: "/dividend-calendar",
    });
  });

  it("asigna renta a Cartera", () => {
    expect(getActiveLocation("/tax")).toEqual({ section: "portfolio", itemTo: "/tax" });
  });

  it("asigna admin", () => {
    expect(getActiveLocation("/admin")).toEqual({ section: "admin", itemTo: "/admin" });
  });

  it("devuelve null para rutas desconocidas", () => {
    expect(getActiveLocation("/desconocido")).toEqual({ section: null, itemTo: null });
  });
});

describe("NAV_SECTIONS", () => {
  it("define los bloques y etiquetas esperados", () => {
    expect(NAV_SECTIONS.map((section) => section.label)).toEqual(["Mercado", "Cartera"]);
    expect(NAV_SECTIONS[0].items.map((item) => item.label)).toEqual(["Acciones", "Divisas"]);
    expect(NAV_SECTIONS[1].items.map((item) => item.label)).toEqual([
      "Posiciones",
      "Dividendos cobrados",
      "Intereses",
      "Calendario",
      "Renta",
    ]);
    expect(ADMIN_LINK.label).toBe("Administración");
  });
});
