export type SymbolCode =
  | 'XAUUSD'
  | 'EURUSD'
  | 'GBPUSD'
  | 'USDJPY'
  | 'BTCUSD'
  | 'ETHUSD'
  | 'NASDAQ'
  | 'DXY';

export type Timeframe = '1M' | '5M' | '15M' | '1H' | '4H' | '1D';

export type InstrumentCategory = 'All' | 'FX' | 'Metals' | 'Crypto' | 'Indices';

export type MarketConditionFilter = 'All' | 'Bullish' | 'Bearish' | 'High Vol';

export type TrendDirection = 'Bullish' | 'Bearish' | 'Neutral';

export type VolatilityLevel = 'Low' | 'Normal' | 'Elevated';

export type AIProviderId = 'gemini' | 'groq' | 'openrouter' | 'ollama';

export type NavSectionId =
  | 'overview'
  | 'terminal'
  | 'intelligence'
  | 'analyst'
  | 'journal'
  | 'analytics'
  | 'risk'
  | 'calendar'
  | 'reports'
  | 'watchlist'
  | 'integrations'
  | 'settings';

export type WorkspaceId = 'main-desk' | 'london-fx' | 'macro-gold';

export type PerformancePeriod = '7D' | '30D' | '90D' | 'YTD' | 'ALL';

export type ReportFormat = 'PDF' | 'DOCX' | 'XLSX' | 'CSV';

export interface CandlePoint {
  time: number; // Unix timestamp in seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface InstrumentQuote {
  symbol: SymbolCode;
  name: string;
  category: Exclude<InstrumentCategory, 'All'>;
  price: number;
  bid: number;
  ask: number;
  changePct: number;
  changeAbs: number;
  decimals: number;
  trend: TrendDirection;
  volatility: VolatilityLevel;
  sparkline: number[];
  source: string;
  isDemo: boolean;
  updatedAt: string;
  high24h: number;
  low24h: number;
  spreadPips: number;
}

export interface TradeRecord {
  id: string;
  ticketId: string;
  account: string;
  symbol: SymbolCode;
  side: 'BUY' | 'SELL';
  lotSize: number;
  entryPrice: number;
  exitPrice: number | null;
  stopLoss: number;
  takeProfit: number;
  openTime: string;
  closeTime: string | null;
  netPnl: number;
  commission: number;
  swap: number;
  status: 'Closed' | 'Open' | 'Partial';
  setupTag: string;
  notes: string;
  rMultiple: number;
  isDemo: boolean;
}

export interface PerformanceMetrics {
  winRate: number;
  netProfit: number;
  accountBalance: number;
  startingBalance: number;
  profitFactor: number;
  maxDrawdownPct: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  avgWin: number;
  avgLoss: number;
  expectancy: number;
}

export interface AIAnalysisResult {
  id: string;
  mode: 'chart' | 'trend' | 'trades' | 'conclusion' | 'custom';
  symbol: SymbolCode;
  timeframe: Timeframe;
  provider: AIProviderId;
  model: string;
  trend: string;
  structure: string;
  momentum: string;
  volatility: string;
  supportLevels: number[];
  resistanceLevels: number[];
  bullishScenario: string;
  bearishScenario: string;
  riskFactors: string[];
  conclusion: string;
  timestamp: string;
  dataBasis: string;
}

export interface EconomicEvent {
  id: string;
  time: string;
  currency: string;
  impact: 'High' | 'Medium' | 'Low';
  title: string;
  actual: string;
  forecast: string;
  previous: string;
  source: string;
  isDemo: boolean;
}

export interface IntegrationStatus {
  mt5: {
    connected: boolean;
    mode: 'demo' | 'bridge';
    accountId: string;
    serverName: string;
    lastVerifiedAt: string | null;
    error: string | null;
  };
  ai: {
    activeProvider: AIProviderId;
    activeModel: string;
    geminiServerConfigured: boolean;
    groqConfigured: boolean;
    openrouterConfigured: boolean;
    ollamaConfigured: boolean;
    ollamaUrl: string;
  };
  marketData: {
    sourceLabel: string;
    isDemo: boolean;
    tradingViewWidgetEnabled: boolean;
  };
}

export interface ReportConfig {
  startDate: string;
  endDate: string;
  account: string;
  symbolFilter: SymbolCode | 'ALL';
  includeCharts: boolean;
  includeAiConclusion: boolean;
  format: ReportFormat;
}

export interface ReportHistoryItem {
  id: string;
  title: string;
  createdAt: string;
  format: ReportFormat;
  startDate: string;
  endDate: string;
  account: string;
  symbolFilter: string;
  tradeCount: number;
  netProfit: number;
  config: ReportConfig;
}

export interface ChartDrawingLine {
  id: string;
  type: 'horizontal' | 'trend';
  price: number;
  priceEnd?: number;
  timeStart?: number;
  timeEnd?: number;
  label: string;
  color: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  time: string;
  read: boolean;
  category: 'system' | 'market' | 'risk' | 'report';
}
