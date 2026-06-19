import axios from "axios";

const api = axios.create({ baseURL: "/api" });

export interface SymbolSearchResult {
  symbol: string;
  name: string;
  exchange: string | null;
  type: string | null;
}

export interface SymbolSummary {
  symbol: string;
  name: string | null;
  sector: string | null;
  marketCap: number | null;
  peRatio: number | null;
  beta: number | null;
  dividendYield: number | null;
  frequency: string | null;
}

export interface DashboardItem {
  symbol: string;
  name: string | null;
  sector: string | null;
  currency: string;
  price: number | null;
  lastUpdated: string | null;
  peRatio: number | null;
  beta: number | null;
  marketCap: number | null;
  frequency: string | null;
  lastDividend: number | null;
  lastExDate: string | null;
  annualDividend: number | null;
  yieldPct: number | null;
}

export interface Quote {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface Dividend {
  exDate: string;
  amount: number;
}

export interface ForexRate {
  date: string;
  rate: number;
}

export interface PositionSummary {
  symbol: string;
  buys: number;
  sells: number;
  totalShares: number;
  totalInvestedEur: number;
  totalRecoveredEur: number;
  totalCost: number;
  netInvestedEur: number;
  currentPriceUsd: number | null;
  usdEurRate: number | null;
  currentValueEur: number | null;
  plEur: number | null;
  plPct: number | null;
  fullySold: boolean;
  totalDivEur: number;
  divPayments: number;
  lastDivEur: number | null;
  lastDivDate: string | null;
  yieldReal: number | null;
  totalReturnEur: number;
  totalReturnPct: number | null;
  currency: string;
  currentPriceRaw: number | null;
  currentPriceEur: number | null;
}

export interface NewPosition {
  symbol: string;
  type: "BUY" | "SELL";
  purchaseDate: string;
  shares: number;
  pricePerShare: number;
  amountEur: number;
  operationCost: number;
  notes?: string;
}

export interface Position {
  id: number;
  symbol: string;
  type: "BUY" | "SELL";
  purchaseDate: string;
  shares: number;
  pricePerShare: number;
  amountEur: number;
  operationCost: number;
  notes: string | null;
}

export interface DividendReceived {
  id: number;
  symbol: string;
  paymentDate: string;
  exDate: string;
  shares: number;
  currency: string;
  grossPerShare: number;
  grossAmountLocal: number;
  withheldLocal: number;
  exchangeRate: number;
  withheldEur: number;
  netAmountEur: number;
  notes: string | null;
}

export interface DividendReceivedSummary {
  symbol: string;
  totalNetEur: number;
  totalWithheld: number;
  byYear: {
    year: number;
    netEur: number;
    withheld: number;
    payments: number;
  }[];
}

export interface NewDividendReceived {
  symbol: string;
  paymentDate: string;
  exDate: string;
  shares: number;
  currency: string;
  grossPerShare: number;
  grossAmountLocal: number;
  withheldLocal: number;
  exchangeRate: number;
  withheldEur: number;
  netAmountEur: number;
  notes?: string;
}

export const apiClient = {
  getDashboard: () =>
    api.get<DashboardItem[]>("/dashboard").then((r) => r.data),
  getSymbols: () => api.get<SymbolSummary[]>("/symbols").then((r) => r.data),
  getSymbol: (s: string) =>
    api.get<SymbolSummary>(`/symbols/${s}`).then((r) => r.data),
  getQuotes: (s: string, limit = 90) =>
    api.get<Quote[]>(`/quotes/${s}`, { params: { limit } }).then((r) => r.data),
  getDividends: (s: string) =>
    api.get<Dividend[]>(`/dividends/${s}`).then((r) => r.data),
  getForex: (base = "USD", quote = "EUR", limit = 365) =>
    api
      .get<ForexRate[]>(`/forex/${base}/${quote}`, { params: { limit } })
      .then((r) => r.data),
  getSymbolSectors: () =>
    api.get<SymbolSummary[]>("/symbols").then((r) =>
      r.data.reduce(
        (acc, s) => {
          acc[s.symbol] = s.sector;
          return acc;
        },
        {} as Record<string, string | null>,
      ),
    ),
  addSymbol: (symbol: string) =>
    api
      .post<{
        symbol: string;
        name: string;
        active: boolean;
        message: string;
      }>("/symbols", { symbol })
      .then((r) => r.data),
  searchSymbols: (q: string) =>
    api
      .get<SymbolSearchResult[]>("/symbols/search", { params: { q } })
      .then((r) => r.data),
  getPortfolio: () =>
    api.get<PositionSummary[]>("/positions/summary").then((r) => r.data),
  addPosition: (data: NewPosition) =>
    api.post("/positions", data).then((r) => r.data),
  getPositions: (symbol: string) =>
    api.get<Position[]>(`/positions/${symbol}`).then((r) => r.data),
  deletePosition: (id: number) =>
    api.delete(`/positions/${id}`).then((r) => r.data),
  getDividendsReceived: (symbol?: string) =>
    api
      .get<
        DividendReceived[]
      >("/dividends-received", { params: symbol ? { symbol } : {} })
      .then((r) => r.data),
  getDividendsReceivedSummary: () =>
    api
      .get<DividendReceivedSummary[]>("/dividends-received/summary")
      .then((r) => r.data),
  addDividendReceived: (data: NewDividendReceived) =>
    api.post("/dividends-received", data).then((r) => r.data),
  deleteDividendReceived: (id: number) =>
    api.delete(`/dividends-received/${id}`).then((r) => r.data),
};
