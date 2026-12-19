import axios from "axios";

const api = axios.create({ baseURL: "/api", timeout: 15000 });

export function getApiErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    const data = err.response?.data as { error?: string } | undefined;
    if (data?.error) return data.error;
  }
  return fallback;
}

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

export interface SymbolProfile extends SymbolSummary {
  symbol: string;
  name: string | null;
  sector: string | null;
  industry: string | null;
  country: string | null;
  exchange: string | null;
  currency: string | null;
  description: string | null;
  employees: number | null;
  website: string | null;
  frequency: string | null;
  marketCap: number | null;
  peRatio: number | null;
  forwardPeRatio: number | null;
  trailingEps: number | null;
  forwardEps: number | null;
  pegRatio: number | null;
  beta: number | null;
  fiftyTwoWeekHigh: number | null;
  fiftyTwoWeekLow: number | null;
  dividendYield: number | null;
  payoutRatio: number | null;
  revenuePerShare: number | null;
  returnOnEquity: number | null;
  debtToEquity: number | null;
  currentRatio: number | null;
  grossMargin: number | null;
  operatingMargin: number | null;
  profitMargin: number | null;
}

export interface DashboardItem {
  symbol: string;
  name: string | null;
  sector: string | null;
  currency: string;
  price: number | null;
  lastUpdated: string | null;
  peRatio: number | null;
  forwardPe: number | null;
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

export interface ForexPair {
  base: string;
  quote: string;
  pair: string;
  lastDate: string | null;
  count: number;
}

export interface PositionSummary {
  symbol: string;
  name: string | null;
  buys: number;
  sells: number;
  totalShares: number;
  totalInvestedEur: number;
  totalRecoveredEur: number;
  totalCost: number;
  netInvestedEur: number;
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
  eurRate: number | null;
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
  name: string | null;
  totalNetEur: number;
  totalWithheld: number;
  byYear: {
    year: number;
    netEur: number;
    withheld: number;
    payments: number;
  }[];
}

export interface DividendMonthlyPoint {
  month: string;
  grossEur: number;
  netEur: number;
  taxesEur: number;
  payments: number;
}

export interface DividendForecastEvent {
  symbol: string;
  name: string | null;
  exDate: string;
  paymentDate: string | null;
  currency: string;
  shares: number;
  amountPerShare: number;
  grossLocal: number;
  grossEur: number | null;
  netEur: number | null;
  confirmed: boolean;
  pendingPayment: boolean;
  frequency: string;
}

export interface DividendForecastSummary {
  generatedAt: string;
  horizonMonths: number;
  events: DividendForecastEvent[];
  totals: {
    grossEur: number;
    netEur: number;
    events: number;
    symbols: number;
  };
}

export interface TaxDividendRow {
  id: number;
  symbol: string;
  name: string | null;
  country: string | null;
  currency: string;
  exDate: string;
  paymentDate: string;
  grossEur: number;
  originWithheldEur: number;
  destinationWithheldEur: number;
  netEur: number;
  countsFor0588: boolean;
}

export interface InterestEntity {
  id: number;
  name: string;
  createdAt: string;
}

export interface BankInterest {
  id: number;
  entityId: number;
  entityName: string;
  accrualDate: string;
  paymentDate: string;
  grossAmountEur: number;
  withheldEur: number;
  netAmountEur: number;
  notes: string | null;
  createdAt: string;
}

export interface NewBankInterest {
  entityId: number;
  accrualDate: string;
  paymentDate: string;
  grossAmountEur: number;
  withheldEur: number;
  netAmountEur: number;
  notes?: string;
}

export interface TaxInterestRow {
  id: number;
  entityId: number;
  entityName: string;
  accrualDate: string;
  paymentDate: string;
  grossEur: number;
  withheldEur: number;
  netEur: number;
  notes: string | null;
}

export interface TaxSummary {
  year: number;
  availableYears: number[];
  rows: TaxDividendRow[];
  box0029: {
    grossIncomeEur: number;
    destinationWithheldEur: number;
  };
  box0588: {
    foreignGrossEur: number;
    foreignTaxPaidEur: number;
  };
  interestRows: TaxInterestRow[];
  box0027: {
    grossIncomeEur: number;
    withheldEur: number;
    netEur: number;
  };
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

export type AdminRunStatus = "running" | "success" | "partial" | "error";
export type FreshnessStatus = "ok" | "stale" | "never";

export interface AdminRun {
  id: number;
  task: string;
  trigger: string;
  status: AdminRunStatus;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  processed: number;
  errors: number;
  message: string | null;
}

export interface AdminTask {
  name: string;
  label: string;
  schedule: string;
  running: boolean;
  nextRun: string | null;
  lastRun: AdminRun | null;
}

export interface AdminImportState {
  enabled: boolean;
  pausedAt: string | null;
}

export interface AdminOverview {
  generatedAt: string;
  uptimeSeconds: number;
  nodeVersion: string;
  db: "ok" | "down";
  imports: AdminImportState;
  counts: {
    symbols: number;
    stocks: number;
    dividends: number;
    exchangeRates: number;
    positions: number;
    dividendsReceived: number;
    incidents24h: number;
  };
  latest: {
    quote: { symbol: string; date: string; close: number } | null;
    dividend: { symbol: string; date: string; amount: number } | null;
    profile: { symbol: string; updatedAt: string } | null;
    forex: { pair: string; date: string; rate: number } | null;
  };
  tasks: AdminTask[];
}

export interface AdminFreshnessRow {
  symbol: string;
  name: string | null;
  currency: string;
  lastQuoteDate: string | null;
  lastQuoteClose: number | null;
  lastDividendExDate: string | null;
  profileUpdatedAt: string | null;
  quoteStatus: FreshnessStatus;
  profileStatus: FreshnessStatus;
  status: FreshnessStatus;
}

export interface AdminFreshness {
  generatedAt: string;
  thresholds: { quoteStaleDays: number; profileStaleDays: number };
  summary: { total: number; ok: number; stale: number; never: number };
  rows: AdminFreshnessRow[];
}

export interface AdminIncident {
  id: number;
  task: string;
  level: "warn" | "error";
  symbol: string | null;
  message: string;
  createdAt: string;
  runId: number | null;
}

export interface AdminRunDetail {
  run: AdminRun;
  incidents: AdminIncident[];
}

export const apiClient = {
  getDashboard: () => api.get<DashboardItem[]>("/dashboard").then((r) => r.data),
  getSymbols: () => api.get<SymbolSummary[]>("/symbols").then((r) => r.data),
  getSymbol: (s: string) => api.get<SymbolProfile>(`/symbols/${s}`).then((r) => r.data),
  getQuotes: (s: string, limit = 90) =>
    api.get<Quote[]>(`/quotes/${s}`, { params: { limit } }).then((r) => r.data),
  getDividends: (s: string) => api.get<Dividend[]>(`/dividends/${s}`).then((r) => r.data),
  getForex: (base = "USD", quote = "EUR", limit = 365) =>
    api.get<ForexRate[]>(`/forex/${base}/${quote}`, { params: { limit } }).then((r) => r.data),
  getForexPairs: () => api.get<ForexPair[]>("/forex").then((r) => r.data),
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
    api.get<SymbolSearchResult[]>("/symbols/search", { params: { q } }).then((r) => r.data),
  getPortfolio: () => api.get<PositionSummary[]>("/positions/summary").then((r) => r.data),
  addPosition: (data: NewPosition) => api.post("/positions", data).then((r) => r.data),
  updatePosition: (id: number, data: NewPosition) =>
    api.put<Position>(`/positions/${id}`, data).then((r) => r.data),
  getPositions: (symbol: string) => api.get<Position[]>(`/positions/${symbol}`).then((r) => r.data),
  deletePosition: (id: number) => api.delete(`/positions/${id}`).then((r) => r.data),
  getDividendsReceived: (symbol?: string) =>
    api
      .get<DividendReceived[]>("/dividends-received", { params: symbol ? { symbol } : {} })
      .then((r) => r.data),
  getDividendsReceivedSummary: () =>
    api.get<DividendReceivedSummary[]>("/dividends-received/summary").then((r) => r.data),
  getDividendsReceivedMonthly: () =>
    api.get<DividendMonthlyPoint[]>("/dividends-received/monthly").then((r) => r.data),
  addDividendReceived: (data: NewDividendReceived) =>
    api.post("/dividends-received", data).then((r) => r.data),
  updateDividendReceived: (id: number, data: NewDividendReceived) =>
    api.put<DividendReceived>(`/dividends-received/${id}`, data).then((r) => r.data),
  deleteDividendReceived: (id: number) =>
    api.delete(`/dividends-received/${id}`).then((r) => r.data),
  getDividendForecast: () =>
    api.get<DividendForecastSummary>("/forecast/dividends").then((r) => r.data),
  getInterestEntities: () => api.get<InterestEntity[]>("/interest-entities").then((r) => r.data),
  addInterestEntity: (data: { name: string }) =>
    api.post<InterestEntity>("/interest-entities", data).then((r) => r.data),
  updateInterestEntity: (id: number, data: { name: string }) =>
    api.put<InterestEntity>(`/interest-entities/${id}`, data).then((r) => r.data),
  deleteInterestEntity: (id: number) => api.delete(`/interest-entities/${id}`).then((r) => r.data),
  getBankInterests: () => api.get<BankInterest[]>("/bank-interests").then((r) => r.data),
  addBankInterest: (data: NewBankInterest) =>
    api.post<BankInterest>("/bank-interests", data).then((r) => r.data),
  updateBankInterest: (id: number, data: NewBankInterest) =>
    api.put<BankInterest>(`/bank-interests/${id}`, data).then((r) => r.data),
  deleteBankInterest: (id: number) => api.delete(`/bank-interests/${id}`).then((r) => r.data),
  getTaxSummary: (year?: number) =>
    api
      .get<TaxSummary>("/tax/summary", { params: year != null ? { year } : {} })
      .then((r) => r.data),
  getAdminOverview: () => api.get<AdminOverview>("/admin/overview").then((r) => r.data),
  getAdminImports: () => api.get<AdminImportState>("/admin/imports").then((r) => r.data),
  updateAdminImports: (enabled: boolean) =>
    api.put<AdminImportState>("/admin/imports", { enabled }).then((r) => r.data),
  getAdminFreshness: (params?: { onlyStale?: boolean; limit?: number }) =>
    api.get<AdminFreshness>("/admin/freshness", { params }).then((r) => r.data),
  getAdminRuns: (params?: { task?: string; limit?: number }) =>
    api.get<AdminRun[]>("/admin/runs", { params }).then((r) => r.data),
  getAdminRunDetail: (id: number) =>
    api.get<AdminRunDetail>(`/admin/runs/${id}`).then((r) => r.data),
  getAdminIncidents: (params?: {
    task?: string;
    symbol?: string;
    level?: string;
    runId?: number;
    limit?: number;
  }) => api.get<AdminIncident[]>("/admin/incidents", { params }).then((r) => r.data),
};
