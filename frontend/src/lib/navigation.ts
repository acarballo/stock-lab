export type SectionKey = "market" | "portfolio";

export interface NavItem {
  to: string;
  label: string;
  match?: (pathname: string) => boolean;
}

export interface NavSection {
  key: SectionKey;
  label: string;
  items: NavItem[];
}

export interface ActiveLocation {
  section: SectionKey | "admin" | null;
  itemTo: string | null;
}

export const NAV_SECTIONS: NavSection[] = [
  {
    key: "market",
    label: "Mercado",
    items: [
      {
        to: "/",
        label: "Acciones",
        match: (pathname) => pathname === "/" || pathname.startsWith("/symbol/"),
      },
      { to: "/forex", label: "Divisas" },
    ],
  },
  {
    key: "portfolio",
    label: "Cartera",
    items: [
      { to: "/portfolio", label: "Posiciones" },
      { to: "/dividends-received", label: "Dividendos cobrados" },
      { to: "/interests", label: "Intereses" },
      { to: "/dividend-calendar", label: "Calendario" },
      { to: "/tax", label: "Renta" },
    ],
  },
];

export const ADMIN_LINK = { to: "/admin", label: "Administración" };

export function getActiveLocation(pathname: string): ActiveLocation {
  if (pathname === ADMIN_LINK.to) {
    return { section: "admin", itemTo: ADMIN_LINK.to };
  }

  for (const section of NAV_SECTIONS) {
    for (const item of section.items) {
      const isActive = item.match ? item.match(pathname) : pathname === item.to;
      if (isActive) {
        return { section: section.key, itemTo: item.to };
      }
    }
  }

  return { section: null, itemTo: null };
}
