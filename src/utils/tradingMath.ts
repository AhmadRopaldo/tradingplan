import type {
  CandlePoint,
  PerformanceMetrics,
  PerformancePeriod,
  SymbolCode,
  TradeRecord,
} from '../types/trading';

export const SYMBOL_DECIMALS: Record<SymbolCode, number> = {
  XAUUSD: 2,
  EURUSD: 5,
  GBPUSD: 5,
  USDJPY: 3,
  BTCUSD: 2,
  ETHUSD: 2,
  NASDAQ: 2,
  DXY: 3,
};

export function formatPrice(price: number | null | undefined, symbol: SymbolCode): string {
  if (price === null || price === undefined || !Number.isFinite(price)) return '—';
  return price.toFixed(SYMBOL_DECIMALS[symbol] ?? 2);
}

export function formatCurrency(value: number, showPlus = true): string {
  const abs = Math.abs(value).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  if (value > 0) return `${showPlus ? '+' : ''}$${abs}`;
  if (value < 0) return `-$${abs}`;
  return `$0.00`;
}

export function formatTimestampCompact(iso: string | null): string {
  if (!iso) return 'Open';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const month = d.toLocaleString('en-US', { month: 'short' });
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${month} ${day} ${hh}:${mm}`;
}

export function getActiveMarketSessions(now = new Date()): {
  primary: string;
  activeList: string[];
  utcClock: string;
} {
  const utcHour = now.getUTCHours();
  const active: string[] = [];
  if (utcHour >= 22 || utcHour < 7) active.push('Sydney');
  if (utcHour >= 0 && utcHour < 9) active.push('Tokyo');
  if (utcHour >= 8 && utcHour < 17) active.push('London');
  if (utcHour >= 13 && utcHour < 22) active.push('New York');

  let primary = 'Off-Hours / Rollover';
  if (active.includes('London') && active.includes('New York')) {
    primary = 'London / NY Overlap';
  } else if (active.includes('London')) {
    primary = 'London Session';
  } else if (active.includes('New York')) {
    primary = 'New York Session';
  } else if (active.includes('Tokyo')) {
    primary = 'Tokyo / Asia Session';
  } else if (active.includes('Sydney')) {
    primary = 'Sydney Session';
  }

  const hh = String(now.getUTCHours()).padStart(2, '0');
  const mm = String(now.getUTCMinutes()).padStart(2, '0');
  const ss = String(now.getUTCSeconds()).padStart(2, '0');

  return {
    primary,
    activeList: active,
    utcClock: `${hh}:${mm}:${ss} UTC`,
  };
}

export function filterTradesByPeriod(
  trades: TradeRecord[],
  period: PerformancePeriod,
  accountFilter = 'ALL'
): TradeRecord[] {
  const now = Date.now();
  const dayMs = 24 * 3600 * 1000;
  let cutoff = 0;

  if (period === '7D') cutoff = now - 7 * dayMs;
  else if (period === '30D') cutoff = now - 30 * dayMs;
  else if (period === '90D') cutoff = now - 90 * dayMs;
  else if (period === 'YTD') {
    const startOfYear = new Date(new Date().getFullYear(), 0, 1).getTime();
    cutoff = startOfYear;
  }

  return trades.filter((t) => {
    if (accountFilter !== 'ALL' && t.account !== accountFilter) return false;
    if (cutoff === 0) return true;
    const ts = new Date(t.closeTime ?? t.openTime).getTime();
    return ts >= cutoff;
  });
}

export function computePerformanceMetrics(
  trades: TradeRecord[],
  startingBalance = 100000
): PerformanceMetrics {
  const ordered = [...trades].sort(
    (a, b) => new Date(a.openTime).getTime() - new Date(b.openTime).getTime()
  );

  let grossProfit = 0;
  let grossLoss = 0;
  let winningTrades = 0;
  let losingTrades = 0;
  let equity = startingBalance;
  let peak = startingBalance;
  let maxDrawdownPct = 0;

  for (const t of ordered) {
    if (t.netPnl > 0) {
      grossProfit += t.netPnl;
      winningTrades += 1;
    } else if (t.netPnl < 0) {
      grossLoss += Math.abs(t.netPnl);
      losingTrades += 1;
    }
    equity += t.netPnl;
    if (equity > peak) peak = equity;
    const dd = peak > 0 ? ((peak - equity) / peak) * 100 : 0;
    if (dd > maxDrawdownPct) maxDrawdownPct = dd;
  }

  const totalTrades = ordered.length;
  const netProfit = grossProfit - grossLoss;
  const winRate = totalTrades > 0 ? (winningTrades / totalTrades) * 100 : 0;
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.99 : 0;
  const avgWin = winningTrades > 0 ? grossProfit / winningTrades : 0;
  const avgLoss = losingTrades > 0 ? grossLoss / losingTrades : 0;
  const expectancy = totalTrades > 0 ? netProfit / totalTrades : 0;

  return {
    winRate: Number(winRate.toFixed(1)),
    netProfit: Number(netProfit.toFixed(2)),
    accountBalance: Number((startingBalance + netProfit).toFixed(2)),
    startingBalance,
    profitFactor: Number(profitFactor.toFixed(2)),
    maxDrawdownPct: Number(maxDrawdownPct.toFixed(2)),
    totalTrades,
    winningTrades,
    losingTrades,
    avgWin: Number(avgWin.toFixed(2)),
    avgLoss: Number(avgLoss.toFixed(2)),
    expectancy: Number(expectancy.toFixed(2)),
  };
}

export function buildEquityCurve(
  trades: TradeRecord[],
  startingBalance = 100000
): Array<{ label: string; equity: number; pnl: number; drawdownPct: number }> {
  const ordered = [...trades].sort(
    (a, b) => new Date(a.closeTime ?? a.openTime).getTime() - new Date(b.closeTime ?? b.openTime).getTime()
  );

  let equity = startingBalance;
  let peak = startingBalance;
  const points = [{ label: 'Start', equity: startingBalance, pnl: 0, drawdownPct: 0 }];

  for (const t of ordered) {
    equity = Number((equity + t.netPnl).toFixed(2));
    if (equity > peak) peak = equity;
    const dd = peak > 0 ? Number((((peak - equity) / peak) * 100).toFixed(2)) : 0;
    points.push({
      label: formatTimestampCompact(t.closeTime ?? t.openTime),
      equity,
      pnl: t.netPnl,
      drawdownPct: dd,
    });
  }
  return points;
}

export function calculateEMA(candles: CandlePoint[], period: number): Array<{ time: number; value: number }> {
  if (candles.length < period) return [];
  const k = 2 / (period + 1);
  let ema = candles.slice(0, period).reduce((sum, c) => sum + c.close, 0) / period;
  const result: Array<{ time: number; value: number }> = [{ time: candles[period - 1].time, value: ema }];
  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    result.push({ time: candles[i].time, value: ema });
  }
  return result;
}

export function calculateSMA(candles: CandlePoint[], period: number): Array<{ time: number; value: number }> {
  if (candles.length < period) return [];
  const result: Array<{ time: number; value: number }> = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) sum -= candles[i - period].close;
    if (i >= period - 1) {
      result.push({ time: candles[i].time, value: sum / period });
    }
  }
  return result;
}

export function calculateBollinger(
  candles: CandlePoint[],
  period = 20,
  mult = 2
): {
  upper: Array<{ time: number; value: number }>;
  lower: Array<{ time: number; value: number }>;
} {
  const upper: Array<{ time: number; value: number }> = [];
  const lower: Array<{ time: number; value: number }> = [];
  if (candles.length < period) return { upper, lower };

  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1);
    const mean = slice.reduce((acc, c) => acc + c.close, 0) / period;
    const variance = slice.reduce((acc, c) => acc + Math.pow(c.close - mean, 2), 0) / period;
    const std = Math.sqrt(variance);
    upper.push({ time: candles[i].time, value: mean + mult * std });
    lower.push({ time: candles[i].time, value: mean - mult * std });
  }
  return { upper, lower };
}

export function calculateRSI(candles: CandlePoint[], period = 14): Array<{ time: number; value: number }> {
  if (candles.length <= period) return [];
  const result: Array<{ time: number; value: number }> = [];
  let gains = 0;
  let losses = 0;

  for (let i = 1; i <= period; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;
  let rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  result.push({
    time: candles[period].time,
    value: avgLoss === 0 ? 100 : 100 - 100 / (1 + rs),
  });

  for (let i = period + 1; i < candles.length; i++) {
    const diff = candles[i].close - candles[i - 1].close;
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    result.push({
      time: candles[i].time,
      value: avgLoss === 0 ? 100 : 100 - 100 / (1 + rs),
    });
  }
  return result;
}

export function detectSupportResistance(
  candles: CandlePoint[]
): { supports: number[]; resistances: number[] } {
  if (candles.length < 20) return { supports: [], resistances: [] };
  const recent = candles.slice(-80);
  const currentPrice = recent[recent.length - 1].close;
  const swingLows: number[] = [];
  const swingHighs: number[] = [];

  for (let i = 2; i < recent.length - 2; i++) {
    const c = recent[i];
    if (
      c.low < recent[i - 1].low &&
      c.low < recent[i - 2].low &&
      c.low < recent[i + 1].low &&
      c.low < recent[i + 2].low
    ) {
      swingLows.push(c.low);
    }
    if (
      c.high > recent[i - 1].high &&
      c.high > recent[i - 2].high &&
      c.high > recent[i + 1].high &&
      c.high > recent[i + 2].high
    ) {
      swingHighs.push(c.high);
    }
  }

  const supports = swingLows
    .filter((p) => p < currentPrice)
    .sort((a, b) => b - a)
    .slice(0, 2);
  const resistances = swingHighs
    .filter((p) => p > currentPrice)
    .sort((a, b) => a - b)
    .slice(0, 2);

  return { supports, resistances };
}
