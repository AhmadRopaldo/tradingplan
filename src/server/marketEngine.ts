import type {
  CandlePoint,
  EconomicEvent,
  InstrumentQuote,
  SymbolCode,
  Timeframe,
  TradeRecord,
} from '../types/trading.ts';

interface SymbolSpec {
  symbol: SymbolCode;
  name: string;
  category: 'FX' | 'Metals' | 'Crypto' | 'Indices';
  basePrice: number;
  decimals: number;
  pipSize: number;
  spreadPips: number;
  volatilityFactor: number;
  bias: number;
}

export const SYMBOL_SPECS: Record<SymbolCode, SymbolSpec> = {
  XAUUSD: {
    symbol: 'XAUUSD',
    name: 'Gold Spot / US Dollar',
    category: 'Metals',
    basePrice: 2648.4,
    decimals: 2,
    pipSize: 0.1,
    spreadPips: 1.8,
    volatilityFactor: 0.0024,
    bias: 0.00018,
  },
  EURUSD: {
    symbol: 'EURUSD',
    name: 'Euro / US Dollar',
    category: 'FX',
    basePrice: 1.0584,
    decimals: 5,
    pipSize: 0.0001,
    spreadPips: 0.6,
    volatilityFactor: 0.0011,
    bias: -0.00008,
  },
  GBPUSD: {
    symbol: 'GBPUSD',
    name: 'British Pound / US Dollar',
    category: 'FX',
    basePrice: 1.2712,
    decimals: 5,
    pipSize: 0.0001,
    spreadPips: 0.9,
    volatilityFactor: 0.0013,
    bias: 0.00005,
  },
  USDJPY: {
    symbol: 'USDJPY',
    name: 'US Dollar / Japanese Yen',
    category: 'FX',
    basePrice: 150.42,
    decimals: 3,
    pipSize: 0.01,
    spreadPips: 0.8,
    volatilityFactor: 0.0014,
    bias: 0.00012,
  },
  BTCUSD: {
    symbol: 'BTCUSD',
    name: 'Bitcoin / US Dollar',
    category: 'Crypto',
    basePrice: 96420.0,
    decimals: 2,
    pipSize: 1,
    spreadPips: 18.0,
    volatilityFactor: 0.0055,
    bias: 0.00035,
  },
  ETHUSD: {
    symbol: 'ETHUSD',
    name: 'Ethereum / US Dollar',
    category: 'Crypto',
    basePrice: 3684.5,
    decimals: 2,
    pipSize: 0.1,
    spreadPips: 1.4,
    volatilityFactor: 0.0062,
    bias: 0.00025,
  },
  NASDAQ: {
    symbol: 'NASDAQ',
    name: 'US Tech 100 Index',
    category: 'Indices',
    basePrice: 20985.25,
    decimals: 2,
    pipSize: 0.25,
    spreadPips: 1.2,
    volatilityFactor: 0.0022,
    bias: 0.0002,
  },
  DXY: {
    symbol: 'DXY',
    name: 'US Dollar Index',
    category: 'Indices',
    basePrice: 106.18,
    decimals: 3,
    pipSize: 0.01,
    spreadPips: 0.3,
    volatilityFactor: 0.0009,
    bias: 0.00004,
  },
};

export const TIMEFRAME_SECONDS: Record<Timeframe, number> = {
  '1M': 60,
  '5M': 300,
  '15M': 900,
  '1H': 3600,
  '4H': 14400,
  '1D': 86400,
};

function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function generateDemoCandles(
  symbol: SymbolCode,
  timeframe: Timeframe,
  count = 220,
  nowSec = Math.floor(Date.now() / 1000)
): CandlePoint[] {
  const spec = SYMBOL_SPECS[symbol];
  const stepSec = TIMEFRAME_SECONDS[timeframe];
  const alignedEnd = Math.floor(nowSec / stepSec) * stepSec;
  const rand = seededRandom(hashString(`${symbol}:${timeframe}`));

  const tfScale = Math.sqrt(stepSec / 3600);
  const vol = spec.volatilityFactor * tfScale;
  const candles: CandlePoint[] = [];

  // Walk backward/forward smoothly so last close aligns near realistic basePrice
  const returns: number[] = [];
  for (let i = 0; i < count; i++) {
    const wave = Math.sin(i * 0.14) * vol * 0.45 + Math.cos(i * 0.045) * vol * 0.3;
    const shock = (rand() - 0.495) * vol * 1.9;
    returns.push(spec.bias * tfScale + wave + shock);
  }

  let price = spec.basePrice * 0.985;
  const rawSeries: number[] = [price];
  for (let i = 0; i < count; i++) {
    price = price * (1 + returns[i]);
    rawSeries.push(price);
  }

  const scaleAdjust = spec.basePrice / rawSeries[rawSeries.length - 1];

  for (let i = 0; i < count; i++) {
    const t = alignedEnd - (count - 1 - i) * stepSec;
    const open = Number((rawSeries[i] * scaleAdjust).toFixed(spec.decimals));
    const close = Number((rawSeries[i + 1] * scaleAdjust).toFixed(spec.decimals));
    const wickRange = Math.abs(close - open) + spec.basePrice * vol * (0.35 + rand() * 0.85);
    const high = Number((Math.max(open, close) + wickRange * (0.3 + rand() * 0.5)).toFixed(spec.decimals));
    const low = Number((Math.min(open, close) - wickRange * (0.3 + rand() * 0.5)).toFixed(spec.decimals));
    const volume = Math.round(450 + rand() * 2800 + Math.abs(close - open) / (spec.pipSize * 0.25));

    candles.push({
      time: t,
      open,
      high,
      low,
      close,
      volume,
    });
  }

  // Slight deterministic live micro-movement on the latest candle based on current second
  const latest = candles[candles.length - 1];
  const jitter = Math.sin(nowSec / 4 + hashString(symbol)) * spec.basePrice * vol * 0.12;
  const adjustedClose = Number((latest.close + jitter).toFixed(spec.decimals));
  latest.close = adjustedClose;
  latest.high = Number(Math.max(latest.high, adjustedClose).toFixed(spec.decimals));
  latest.low = Number(Math.min(latest.low, adjustedClose).toFixed(spec.decimals));

  return candles;
}

export function buildDemoQuotes(nowSec = Math.floor(Date.now() / 1000)): InstrumentQuote[] {
  const symbols = Object.keys(SYMBOL_SPECS) as SymbolCode[];
  return symbols.map((symbol) => {
    const spec = SYMBOL_SPECS[symbol];
    const candles = generateDemoCandles(symbol, '1H', 48, nowSec);
    const latest = candles[candles.length - 1];
    const open24 = candles[Math.max(0, candles.length - 25)].open;
    const changeAbs = Number((latest.close - open24).toFixed(spec.decimals));
    const changePct = Number(((changeAbs / open24) * 100).toFixed(2));
    const halfSpread = (spec.spreadPips * spec.pipSize) / 2;
    const bid = Number((latest.close - halfSpread).toFixed(spec.decimals));
    const ask = Number((latest.close + halfSpread).toFixed(spec.decimals));

    const recent16 = candles.slice(-16);
    const sparkline = recent16.map((c) => c.close);
    const high24h = Math.max(...candles.slice(-24).map((c) => c.high));
    const low24h = Math.min(...candles.slice(-24).map((c) => c.low));

    const avgRange =
      candles.slice(-10).reduce((acc, c) => acc + (c.high - c.low) / c.open, 0) / 10;
    const volatility =
      avgRange > spec.volatilityFactor * 1.45
        ? 'Elevated'
        : avgRange < spec.volatilityFactor * 0.8
          ? 'Low'
          : 'Normal';

    const trend = changePct > 0.18 ? 'Bullish' : changePct < -0.18 ? 'Bearish' : 'Neutral';

    return {
      symbol,
      name: spec.name,
      category: spec.category,
      price: latest.close,
      bid,
      ask,
      changePct,
      changeAbs,
      decimals: spec.decimals,
      trend,
      volatility,
      sparkline,
      source: 'Demo Feed',
      isDemo: true,
      updatedAt: new Date(nowSec * 1000).toISOString(),
      high24h: Number(high24h.toFixed(spec.decimals)),
      low24h: Number(low24h.toFixed(spec.decimals)),
      spreadPips: spec.spreadPips,
    };
  });
}

export function createInitialDemoTrades(nowMs = Date.now()): TradeRecord[] {
  const hour = 3600 * 1000;
  const day = 24 * hour;
  const iso = (offsetMs: number) => new Date(nowMs - offsetMs).toISOString();

  return [
    {
      id: 'tr-1',
      ticketId: 'MT5-904821',
      account: 'Demo Main · #510924',
      symbol: 'XAUUSD',
      side: 'BUY',
      lotSize: 0.4,
      entryPrice: 2631.5,
      exitPrice: null,
      stopLoss: 2619.0,
      takeProfit: 2664.0,
      openTime: iso(3 * hour),
      closeTime: null,
      netPnl: 676.0,
      commission: -2.8,
      swap: 0,
      status: 'Open',
      setupTag: 'London Liquidity Sweep',
      notes: 'Clean sweep of Asian session low with bullish displacement on 15M.',
      rMultiple: 1.35,
      isDemo: true,
    },
    {
      id: 'tr-2',
      ticketId: 'MT5-904798',
      account: 'Demo Main · #510924',
      symbol: 'EURUSD',
      side: 'SELL',
      lotSize: 1.2,
      entryPrice: 1.0618,
      exitPrice: 1.0579,
      stopLoss: 1.0636,
      takeProfit: 1.0575,
      openTime: iso(18 * hour),
      closeTime: iso(11 * hour),
      netPnl: 468.0,
      commission: -8.4,
      swap: -1.2,
      status: 'Closed',
      setupTag: 'NY Open Orderblock',
      notes: 'DXY strength confirmed at NY cash open; scaled out ahead of 1.0575 demand.',
      rMultiple: 2.17,
      isDemo: true,
    },
    {
      id: 'tr-3',
      ticketId: 'MT5-904762',
      account: 'Demo Main · #510924',
      symbol: 'NASDAQ',
      side: 'BUY',
      lotSize: 0.5,
      entryPrice: 20810.0,
      exitPrice: 20964.5,
      stopLoss: 20740.0,
      takeProfit: 20975.0,
      openTime: iso(1.4 * day),
      closeTime: iso(1.1 * day),
      netPnl: 772.5,
      commission: -3.5,
      swap: 0,
      status: 'Closed',
      setupTag: 'VWAP Reclaim',
      notes: 'Strong breadth on mega-cap tech open; trailed stop under higher low.',
      rMultiple: 2.21,
      isDemo: true,
    },
    {
      id: 'tr-4',
      ticketId: 'MT5-904710',
      account: 'Demo Main · #510924',
      symbol: 'GBPUSD',
      side: 'BUY',
      lotSize: 0.8,
      entryPrice: 1.2735,
      exitPrice: 1.2704,
      stopLoss: 1.2704,
      takeProfit: 1.2805,
      openTime: iso(2.3 * day),
      closeTime: iso(2.0 * day),
      netPnl: -248.0,
      commission: -5.6,
      swap: 0,
      status: 'Closed',
      setupTag: 'Range Breakout',
      notes: 'Stopped out on BoE speaker headline spike; risk stayed capped at 0.25%.',
      rMultiple: -1.0,
      isDemo: true,
    },
    {
      id: 'tr-5',
      ticketId: 'MT5-904688',
      account: 'Demo Main · #510924',
      symbol: 'XAUUSD',
      side: 'BUY',
      lotSize: 0.5,
      entryPrice: 2608.2,
      exitPrice: 2639.8,
      stopLoss: 2594.0,
      takeProfit: 2642.0,
      openTime: iso(3.2 * day),
      closeTime: iso(2.7 * day),
      netPnl: 1580.0,
      commission: -3.5,
      swap: -4.2,
      status: 'Closed',
      setupTag: '4H Flag Continuation',
      notes: 'Held overnight through Tokyo consolidation; closed just under weekly resistance.',
      rMultiple: 2.23,
      isDemo: true,
    },
    {
      id: 'tr-6',
      ticketId: 'MT5-904641',
      account: 'FX London · #510988',
      symbol: 'USDJPY',
      side: 'BUY',
      lotSize: 1.0,
      entryPrice: 149.68,
      exitPrice: 150.34,
      stopLoss: 149.32,
      takeProfit: 150.45,
      openTime: iso(4.1 * day),
      closeTime: iso(3.7 * day),
      netPnl: 439.0,
      commission: -7.0,
      swap: 3.8,
      status: 'Closed',
      setupTag: 'US10Y Yield Breakout',
      notes: 'Clean momentum alignment with Treasury yields breaking 4.42%.',
      rMultiple: 1.83,
      isDemo: true,
    },
    {
      id: 'tr-7',
      ticketId: 'MT5-904590',
      account: 'Demo Main · #510924',
      symbol: 'BTCUSD',
      side: 'SELL',
      lotSize: 0.15,
      entryPrice: 97420.0,
      exitPrice: 98110.0,
      stopLoss: 98110.0,
      takeProfit: 95400.0,
      openTime: iso(5.4 * day),
      closeTime: iso(5.1 * day),
      netPnl: -103.5,
      commission: -6.0,
      swap: 0,
      status: 'Closed',
      setupTag: 'Counter-Trend Fade',
      notes: 'Lesson: avoided fighting spot ETF inflow momentum after invalidation hit.',
      rMultiple: -1.0,
      isDemo: true,
    },
    {
      id: 'tr-8',
      ticketId: 'MT5-904512',
      account: 'Demo Main · #510924',
      symbol: 'XAUUSD',
      side: 'SELL',
      lotSize: 0.35,
      entryPrice: 2655.4,
      exitPrice: 2634.0,
      stopLoss: 2666.0,
      takeProfit: 2632.0,
      openTime: iso(6.2 * day),
      closeTime: iso(5.9 * day),
      netPnl: 749.0,
      commission: -2.45,
      swap: 0,
      status: 'Closed',
      setupTag: 'Double Top Rejection',
      notes: 'Clean rejection wick at 2656 supply zone with RSI bearish divergence.',
      rMultiple: 2.02,
      isDemo: true,
    },
    {
      id: 'tr-9',
      ticketId: 'MT5-904440',
      account: 'FX London · #510988',
      symbol: 'EURUSD',
      side: 'BUY',
      lotSize: 1.5,
      entryPrice: 1.0532,
      exitPrice: 1.0518,
      stopLoss: 1.0518,
      takeProfit: 1.0585,
      openTime: iso(8.5 * day),
      closeTime: iso(8.2 * day),
      netPnl: -210.0,
      commission: -10.5,
      swap: 0,
      status: 'Closed',
      setupTag: 'CPI Pre-Positioning',
      notes: 'Entered too early before US CPI release; whipsaw triggered stop.',
      rMultiple: -1.0,
      isDemo: true,
    },
    {
      id: 'tr-10',
      ticketId: 'MT5-904388',
      account: 'Demo Main · #510924',
      symbol: 'NASDAQ',
      side: 'BUY',
      lotSize: 0.6,
      entryPrice: 20540.0,
      exitPrice: 20785.0,
      stopLoss: 20445.0,
      takeProfit: 20800.0,
      openTime: iso(11.0 * day),
      closeTime: iso(10.3 * day),
      netPnl: 1470.0,
      commission: -4.2,
      swap: 0,
      status: 'Closed',
      setupTag: 'EMA20 Pullback',
      notes: 'Textbook 1H EMA20 bounce during NY mid-day trend continuation.',
      rMultiple: 2.58,
      isDemo: true,
    },
    {
      id: 'tr-11',
      ticketId: 'MT5-904301',
      account: 'Demo Main · #510924',
      symbol: 'ETHUSD',
      side: 'BUY',
      lotSize: 1.8,
      entryPrice: 3520.0,
      exitPrice: 3648.0,
      stopLoss: 3455.0,
      takeProfit: 3660.0,
      openTime: iso(14.2 * day),
      closeTime: iso(13.4 * day),
      netPnl: 230.4,
      commission: -4.8,
      swap: -1.6,
      status: 'Closed',
      setupTag: 'ETH/BTC Ratio Reversal',
      notes: 'Captured rotation into large-cap alts on weekend session.',
      rMultiple: 1.97,
      isDemo: true,
    },
    {
      id: 'tr-12',
      ticketId: 'MT5-904215',
      account: 'FX London · #510988',
      symbol: 'GBPUSD',
      side: 'SELL',
      lotSize: 1.0,
      entryPrice: 1.279,
      exitPrice: 1.2724,
      stopLoss: 1.2818,
      takeProfit: 1.272,
      openTime: iso(17.5 * day),
      closeTime: iso(16.9 * day),
      netPnl: 660.0,
      commission: -7.0,
      swap: 0,
      status: 'Closed',
      setupTag: 'London Open Sweep',
      notes: 'Swept previous day high cleanly; hit full target before NY lunch.',
      rMultiple: 2.36,
      isDemo: true,
    },
    {
      id: 'tr-13',
      ticketId: 'MT5-904144',
      account: 'Demo Main · #510924',
      symbol: 'XAUUSD',
      side: 'BUY',
      lotSize: 0.45,
      entryPrice: 2588.0,
      exitPrice: 2576.5,
      stopLoss: 2576.5,
      takeProfit: 2620.0,
      openTime: iso(21.1 * day),
      closeTime: iso(20.8 * day),
      netPnl: -517.5,
      commission: -3.15,
      swap: 0,
      status: 'Closed',
      setupTag: 'Early Support Catch',
      notes: 'Caught falling knife ahead of FOMC minutes; need to wait for 15M MSS.',
      rMultiple: -1.0,
      isDemo: true,
    },
    {
      id: 'tr-14',
      ticketId: 'MT5-904055',
      account: 'Demo Main · #510924',
      symbol: 'BTCUSD',
      side: 'BUY',
      lotSize: 0.2,
      entryPrice: 91850.0,
      exitPrice: 95220.0,
      stopLoss: 90400.0,
      takeProfit: 95500.0,
      openTime: iso(25.0 * day),
      closeTime: iso(23.8 * day),
      netPnl: 674.0,
      commission: -7.2,
      swap: -2.4,
      status: 'Closed',
      setupTag: 'Weekly Breakout Retest',
      notes: 'High-conviction swing; held through minor weekend volatility.',
      rMultiple: 2.32,
      isDemo: true,
    },
    {
      id: 'tr-15',
      ticketId: 'MT5-903977',
      account: 'FX London · #510988',
      symbol: 'USDJPY',
      side: 'SELL',
      lotSize: 1.0,
      entryPrice: 151.85,
      exitPrice: 152.22,
      stopLoss: 152.22,
      takeProfit: 150.9,
      openTime: iso(28.5 * day),
      closeTime: iso(28.1 * day),
      netPnl: -243.0,
      commission: -7.0,
      swap: 0,
      status: 'Closed',
      setupTag: 'BoJ Intervention Fade',
      notes: 'Stopped quickly; BoJ verbal comments had muted follow-through.',
      rMultiple: -1.0,
      isDemo: true,
    },
    {
      id: 'tr-16',
      ticketId: 'MT5-903812',
      account: 'Demo Main · #510924',
      symbol: 'XAUUSD',
      side: 'BUY',
      lotSize: 0.6,
      entryPrice: 2542.0,
      exitPrice: 2584.5,
      stopLoss: 2525.0,
      takeProfit: 2588.0,
      openTime: iso(36.0 * day),
      closeTime: iso(34.7 * day),
      netPnl: 2550.0,
      commission: -4.2,
      swap: -5.1,
      status: 'Closed',
      setupTag: 'Monthly Demand Bounce',
      notes: 'Core macro long following softer US PCE print.',
      rMultiple: 2.5,
      isDemo: true,
    },
  ];
}

export function createDemoEconomicCalendar(nowMs = Date.now()): EconomicEvent[] {
  const hour = 3600 * 1000;
  const fmt = (offsetHours: number) => new Date(nowMs + offsetHours * hour).toISOString();

  return [
    {
      id: 'ev-1',
      time: fmt(-3.5),
      currency: 'EUR',
      impact: 'Medium',
      title: 'Eurozone Manufacturing PMI Final',
      actual: '45.2',
      forecast: '45.2',
      previous: '46.0',
      source: 'Demo Macro Schedule',
      isDemo: true,
    },
    {
      id: 'ev-2',
      time: fmt(-1.2),
      currency: 'GBP',
      impact: 'Low',
      title: 'UK Nationwide Housing Prices YoY',
      actual: '3.7%',
      forecast: '3.4%',
      previous: '2.4%',
      source: 'Demo Macro Schedule',
      isDemo: true,
    },
    {
      id: 'ev-3',
      time: fmt(1.5),
      currency: 'USD',
      impact: 'High',
      title: 'ISM Manufacturing PMI',
      actual: '—',
      forecast: '47.6',
      previous: '46.5',
      source: 'Demo Macro Schedule',
      isDemo: true,
    },
    {
      id: 'ev-4',
      time: fmt(3.0),
      currency: 'USD',
      impact: 'High',
      title: 'JOLTS Job Openings',
      actual: '—',
      forecast: '7.48M',
      previous: '7.44M',
      source: 'Demo Macro Schedule',
      isDemo: true,
    },
    {
      id: 'ev-5',
      time: fmt(14.0),
      currency: 'JPY',
      impact: 'Medium',
      title: 'BoJ Monetary Policy Minutes',
      actual: '—',
      forecast: '—',
      previous: '—',
      source: 'Demo Macro Schedule',
      isDemo: true,
    },
    {
      id: 'ev-6',
      time: fmt(26.5),
      currency: 'USD',
      impact: 'High',
      title: 'ADP Nonfarm Employment Change',
      actual: '—',
      forecast: '152K',
      previous: '233K',
      source: 'Demo Macro Schedule',
      isDemo: true,
    },
    {
      id: 'ev-7',
      time: fmt(31.0),
      currency: 'USD',
      impact: 'High',
      title: 'ISM Services PMI',
      actual: '—',
      forecast: '55.5',
      previous: '56.0',
      source: 'Demo Macro Schedule',
      isDemo: true,
    },
    {
      id: 'ev-8',
      time: fmt(50.5),
      currency: 'USD',
      impact: 'High',
      title: 'Nonfarm Payrolls (NFP) & Unemployment Rate',
      actual: '—',
      forecast: '202K / 4.1%',
      previous: '12K / 4.1%',
      source: 'Demo Macro Schedule',
      isDemo: true,
    },
  ];
}
