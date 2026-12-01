import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CalendarClock,
  CandlestickChart,
  CheckCircle2,
  Plug,
  ShieldAlert,
  ShieldCheck,
  Star,
  TrendingUp,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type {
  AIProviderId,
  EconomicEvent,
  InstrumentQuote,
  IntegrationStatus,
  PerformanceMetrics,
  SymbolCode,
  Timeframe,
  TradeRecord,
} from '../types/trading';
import {
  buildEquityCurve,
  formatCurrency,
  formatPrice,
  formatTimestampCompact,
} from '../utils/tradingMath';

/* 1. PERFORMANCE ANALYTICS VIEW */
export const PerformanceAnalyticsView: React.FC<{
  trades: TradeRecord[];
  metrics: PerformanceMetrics;
}> = ({ trades, metrics }) => {
  const curve = useMemo(() => buildEquityCurve(trades, metrics.startingBalance), [trades, metrics.startingBalance]);

  const bySymbol = useMemo(() => {
    const map = new Map<SymbolCode, { trades: number; wins: number; netPnl: number }>();
    for (const t of trades) {
      const prev = map.get(t.symbol) ?? { trades: 0, wins: 0, netPnl: 0 };
      map.set(t.symbol, {
        trades: prev.trades + 1,
        wins: prev.wins + (t.netPnl > 0 ? 1 : 0),
        netPnl: prev.netPnl + t.netPnl,
      });
    }
    return Array.from(map.entries()).sort((a, b) => b[1].netPnl - a[1].netPnl);
  }, [trades]);

  const equities = curve.map((p) => p.equity);
  const minEq = Math.min(...equities);
  const maxEq = Math.max(...equities);
  const span = maxEq - minEq || 1;
  const svgW = 760;
  const svgH = 210;

  const polylinePts = curve
    .map((p, idx) => {
      const x = 16 + (curve.length > 1 ? ((svgW - 32) * idx) / (curve.length - 1) : (svgW - 32) / 2);
      const y = svgH - 20 - ((p.equity - minEq) / span) * (svgH - 40);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[#171822] border border-[#272833] rounded-lg p-3.5">
          <div className="text-[11px] text-[#9294A3]">Win Rate</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#6EE7A0] mt-1">
            {metrics.winRate.toFixed(1)}%
          </div>
          <div className="text-[11px] text-[#9294A3] mt-1 font-mono tabular-nums">
            {metrics.winningTrades}W / {metrics.losingTrades}L
          </div>
        </div>
        <div className="bg-[#171822] border border-[#272833] rounded-lg p-3.5">
          <div className="text-[11px] text-[#9294A3]">Net Profit</div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
              metrics.netProfit >= 0 ? 'text-[#6EE7A0]' : 'text-[#EC5366]'
            }`}
          >
            {formatCurrency(metrics.netProfit)}
          </div>
          <div className="text-[11px] text-[#9294A3] mt-1 font-mono tabular-nums">
            Expectancy {formatCurrency(metrics.expectancy)} / trade
          </div>
        </div>
        <div className="bg-[#171822] border border-[#272833] rounded-lg p-3.5">
          <div className="text-[11px] text-[#9294A3]">Profit Factor</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#F1F1F5] mt-1">
            {metrics.profitFactor.toFixed(2)}
          </div>
          <div className="text-[11px] text-[#9294A3] mt-1 font-mono tabular-nums">
            Avg Win {formatCurrency(metrics.avgWin)}
          </div>
        </div>
        <div className="bg-[#171822] border border-[#272833] rounded-lg p-3.5">
          <div className="text-[11px] text-[#9294A3]">Max Drawdown</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#EC5366] mt-1">
            -{metrics.maxDrawdownPct.toFixed(2)}%
          </div>
          <div className="text-[11px] text-[#9294A3] mt-1 font-mono tabular-nums">
            Balance {formatCurrency(metrics.accountBalance, false)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
        <div className="lg:col-span-8 bg-[#171822] border border-[#272833] rounded-lg p-3.5">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[#6EE7A0]" />
              <h3 className="text-xs font-semibold text-[#F1F1F5]">Account Equity Curve</h3>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-[#9294A3]">
              Peak {formatCurrency(maxEq, false)} · Low {formatCurrency(minEq, false)}
            </span>
          </div>
          <svg viewBox={`0 0 ${svgW} ${svgH}`} className="w-full h-56 bg-[#14151E] border border-[#272833] rounded-md">
            <polyline
              fill="none"
              stroke={metrics.netProfit >= 0 ? '#6EE7A0' : '#EC5366'}
              strokeWidth="2.4"
              points={polylinePts}
            />
          </svg>
        </div>

        <div className="lg:col-span-4 bg-[#171822] border border-[#272833] rounded-lg p-3.5">
          <h3 className="text-xs font-semibold text-[#F1F1F5] mb-2.5">Performance by Instrument</h3>
          <div className="divide-y divide-[#272833] text-xs font-mono tabular-nums">
            {bySymbol.map(([sym, stat]) => {
              const wr = stat.trades > 0 ? ((stat.wins / stat.trades) * 100).toFixed(0) : '0';
              return (
                <div key={sym} className="py-2 flex items-center justify-between">
                  <div>
                    <span className="font-semibold text-[#F1F1F5]">{sym}</span>
                    <span className="text-[10px] font-sans text-[#9294A3] ml-2">
                      {stat.trades} trades · {wr}% WR
                    </span>
                  </div>
                  <span className={stat.netPnl >= 0 ? 'text-[#6EE7A0]' : 'text-[#EC5366]'}>
                    {formatCurrency(stat.netPnl)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

/* 2. RISK MANAGEMENT VIEW */
export const RiskManagementView: React.FC<{
  metrics: PerformanceMetrics;
  trades: TradeRecord[];
  maxDailyDrawdownPct: number;
  readOnlyMode: boolean;
}> = ({ metrics, trades, maxDailyDrawdownPct, readOnlyMode }) => {
  const [equity, setEquity] = useState(String(metrics.accountBalance));
  const [riskPct, setRiskPct] = useState('1.0');
  const [stopPips, setStopPips] = useState('25');
  const [pipValuePerLot, setPipValuePerLot] = useState('10');

  const eqNum = Math.max(0, Number(equity) || 0);
  const riskNum = Math.max(0, Number(riskPct) || 0);
  const slNum = Math.max(0.1, Number(stopPips) || 1);
  const pipValNum = Math.max(0.1, Number(pipValuePerLot) || 10);

  const dollarRisk = (eqNum * riskNum) / 100;
  const recommendedLots = dollarRisk / (slNum * pipValNum);
  const openTrades = trades.filter((t) => t.status === 'Open');

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      <div className="lg:col-span-5 bg-[#171822] border border-[#272833] rounded-lg p-4 space-y-3">
        <div className="flex items-center gap-2 border-b border-[#272833] pb-2">
          <ShieldAlert className="w-4 h-4 text-[#A78BFA]" />
          <h3 className="text-xs font-semibold text-[#F1F1F5]">Position Size Calculator</h3>
        </div>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-[#9294A3]">Account Balance ($)</span>
            <input
              type="number"
              value={equity}
              onChange={(e) => setEquity(e.target.value)}
              className="h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded font-mono text-[#F1F1F5]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-[#9294A3]">Risk per Trade (%)</span>
            <input
              type="number"
              step="0.1"
              value={riskPct}
              onChange={(e) => setRiskPct(e.target.value)}
              className="h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded font-mono text-[#F1F1F5]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-[#9294A3]">Stop Loss (Pips / Pts)</span>
            <input
              type="number"
              step="1"
              value={stopPips}
              onChange={(e) => setStopPips(e.target.value)}
              className="h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded font-mono text-[#F1F1F5]"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] text-[#9294A3]">$ / Pip per 1.00 Lot</span>
            <input
              type="number"
              step="0.5"
              value={pipValuePerLot}
              onChange={(e) => setPipValuePerLot(e.target.value)}
              className="h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded font-mono text-[#F1F1F5]"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <div className="p-3 bg-[#14151E] border border-[#272833] rounded-md">
            <span className="text-[10px] text-[#9294A3] block">Suggested Lot Size</span>
            <span className="text-xl font-bold font-mono tabular-nums text-[#6EE7A0]">
              {recommendedLots.toFixed(2)} Lots
            </span>
          </div>
          <div className="p-3 bg-[#14151E] border border-[#272833] rounded-md">
            <span className="text-[10px] text-[#9294A3] block">Capital at Risk</span>
            <span className="text-xl font-bold font-mono tabular-nums text-[#EC5366]">
              {formatCurrency(-dollarRisk)}
            </span>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7 bg-[#171822] border border-[#272833] rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-[#272833] pb-2">
          <h3 className="text-xs font-semibold text-[#F1F1F5]">Drawdown &amp; Execution Guardrails</h3>
          <span className="text-[11px] font-mono text-[#6EE7A0] flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            {readOnlyMode ? 'Read-Only Lock Enforced' : 'Simulation Mode'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
          <div className="p-3 bg-[#14151E] border border-[#272833] rounded-md">
            <span className="text-[10px] text-[#9294A3] block">Current Max Drawdown</span>
            <span className="text-lg font-bold font-mono tabular-nums text-[#F1F1F5]">
              -{metrics.maxDrawdownPct.toFixed(2)}%
            </span>
          </div>
          <div className="p-3 bg-[#14151E] border border-[#272833] rounded-md">
            <span className="text-[10px] text-[#9294A3] block">Configured Limit</span>
            <span className="text-lg font-bold font-mono tabular-nums text-[#EC5366]">
              -{maxDailyDrawdownPct.toFixed(2)}%
            </span>
          </div>
          <div className="p-3 bg-[#14151E] border border-[#272833] rounded-md">
            <span className="text-[10px] text-[#9294A3] block">Open Exposure</span>
            <span className="text-lg font-bold font-mono tabular-nums text-[#A78BFA]">
              {openTrades.length} Position{openTrades.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        <div className="bg-[#14151E] border border-[#272833] rounded-md p-3">
          <div className="text-[11px] font-medium text-[#F1F1F5] mb-2">Active Open Positions</div>
          {openTrades.length === 0 ? (
            <div className="text-xs text-[#9294A3]">No open exposure currently recorded.</div>
          ) : (
            <div className="divide-y divide-[#272833] text-xs font-mono tabular-nums">
              {openTrades.map((t) => (
                <div key={t.id} className="py-2 flex items-center justify-between">
                  <span>
                    {t.symbol} · {t.side} {t.lotSize.toFixed(2)} Lots @ {formatPrice(t.entryPrice, t.symbol)}
                  </span>
                  <span className={t.netPnl >= 0 ? 'text-[#6EE7A0]' : 'text-[#EC5366]'}>
                    {formatCurrency(t.netPnl)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* 3. ECONOMIC CALENDAR VIEW */
export const EconomicCalendarView: React.FC<{ events: EconomicEvent[] }> = ({ events }) => {
  const [currency, setCurrency] = useState('ALL');
  const [impact, setImpact] = useState('ALL');

  const filtered = events.filter((ev) => {
    if (currency !== 'ALL' && ev.currency !== currency) return false;
    if (impact !== 'ALL' && ev.impact !== impact) return false;
    return true;
  });

  return (
    <div className="bg-[#171822] border border-[#272833] rounded-lg overflow-hidden">
      <div className="px-4 py-2.5 bg-[#14151E] border-b border-[#272833] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-4 h-4 text-[#A78BFA]" />
          <h3 className="text-xs font-semibold text-[#F1F1F5]">Economic Calendar</h3>
          <span className="text-[11px] text-[#9294A3]">· Demo Macro Schedule</span>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="h-7 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] text-[11px]"
          >
            {['ALL', 'USD', 'EUR', 'GBP', 'JPY'].map((c) => (
              <option key={c} value={c}>
                {c === 'ALL' ? 'All Currencies' : c}
              </option>
            ))}
          </select>
          <select
            value={impact}
            onChange={(e) => setImpact(e.target.value)}
            className="h-7 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] text-[11px]"
          >
            {['ALL', 'High', 'Medium', 'Low'].map((i) => (
              <option key={i} value={i}>
                {i === 'ALL' ? 'All Impact' : `${i} Impact`}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#14151E]/60 border-b border-[#272833] text-[#9294A3] text-[11px]">
              <th className="py-2 px-3">Time (Local)</th>
              <th className="py-2 px-3">Currency</th>
              <th className="py-2 px-3">Impact</th>
              <th className="py-2 px-3">Event</th>
              <th className="py-2 px-3 text-right">Actual</th>
              <th className="py-2 px-3 text-right">Forecast</th>
              <th className="py-2 px-3 text-right">Previous</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#272833]">
            {filtered.map((ev) => (
              <tr key={ev.id} className="hover:bg-[#1D1F2C]">
                <td className="py-2.5 px-3 font-mono tabular-nums text-[#9294A3]">
                  {formatTimestampCompact(ev.time)}
                </td>
                <td className="py-2.5 px-3 font-mono font-semibold text-[#F1F1F5]">{ev.currency}</td>
                <td className="py-2.5 px-3">
                  <span
                    className={`font-medium ${
                      ev.impact === 'High'
                        ? 'text-[#EC5366]'
                        : ev.impact === 'Medium'
                          ? 'text-[#F59E0B]'
                          : 'text-[#9294A3]'
                    }`}
                  >
                    {ev.impact}
                  </span>
                </td>
                <td className="py-2.5 px-3 text-[#F1F1F5]">{ev.title}</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#F1F1F5]">{ev.actual}</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#9294A3]">{ev.forecast}</td>
                <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#9294A3]">{ev.previous}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* 4. WATCHLIST VIEW */
export const WatchlistView: React.FC<{
  quotes: InstrumentQuote[];
  activeSymbol: SymbolCode;
  onOpenChart: (sym: SymbolCode) => void;
}> = ({ quotes, activeSymbol, onOpenChart }) => {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {quotes.map((q) => {
        const pos = q.changePct >= 0;
        return (
          <div
            key={q.symbol}
            className={`bg-[#171822] border rounded-lg p-3.5 flex flex-col justify-between gap-3 ${
              q.symbol === activeSymbol ? 'border-[#A78BFA]/60' : 'border-[#272833]'
            }`}
          >
            <div className="flex items-start justify-between">
              <div>
                <div className="flex items-center gap-1.5">
                  <Star className="w-3.5 h-3.5 text-[#F59E0B]" />
                  <span className="text-sm font-mono font-bold text-[#F1F1F5]">{q.symbol}</span>
                </div>
                <div className="text-[11px] text-[#9294A3] mt-0.5">{q.name}</div>
              </div>
              <span
                className={`text-xs font-mono font-semibold tabular-nums ${
                  pos ? 'text-[#6EE7A0]' : 'text-[#EC5366]'
                }`}
              >
                {pos ? '+' : ''}
                {q.changePct.toFixed(2)}%
              </span>
            </div>

            <div className="font-mono tabular-nums">
              <div className="text-xl font-bold text-[#F1F1F5]">{formatPrice(q.price, q.symbol)}</div>
              <div className="text-[11px] text-[#9294A3] mt-1 flex justify-between">
                <span>L: {formatPrice(q.low24h, q.symbol)}</span>
                <span>H: {formatPrice(q.high24h, q.symbol)}</span>
              </div>
            </div>

            <div className="pt-2 border-t border-[#272833] flex items-center justify-between text-[11px]">
              <span className="text-[#9294A3]">
                {q.trend} · {q.volatility} Vol
              </span>
              <button
                type="button"
                onClick={() => onOpenChart(q.symbol)}
                className="px-2 py-1 bg-[#14151E] hover:bg-[#1E202C] border border-[#272833] rounded text-[#F1F1F5] flex items-center gap-1"
              >
                <CandlestickChart className="w-3 h-3 text-[#6EE7A0]" />
                <span>Chart</span>
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* 5. API INTEGRATIONS VIEW */
export const IntegrationsView: React.FC<{
  status: IntegrationStatus;
  authFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onRefreshStatus: (next: IntegrationStatus) => void;
}> = ({ status, authFetch, onRefreshStatus }) => {
  const [bridgeUrl, setBridgeUrl] = useState('');
  const [bridgeToken, setBridgeToken] = useState('');
  const [accountId, setAccountId] = useState('');
  const [mt5Msg, setMt5Msg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testingMt5, setTestingMt5] = useState(false);

  const [provider, setProvider] = useState<AIProviderId>(status.ai.activeProvider);
  const [model, setModel] = useState(status.ai.activeModel);
  const [groqKey, setGroqKey] = useState('');
  const [openrouterKey, setOpenrouterKey] = useState('');
  const [ollamaUrl, setOllamaUrl] = useState(status.ai.ollamaUrl);
  const [aiMsg, setAiMsg] = useState<string | null>(null);

  const handleTestMt5 = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestingMt5(true);
    setMt5Msg(null);
    try {
      const res = await authFetch('/api/integrations/mt5/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bridgeUrl, apiToken: bridgeToken, accountId }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string; status?: IntegrationStatus };
      if (data.status) onRefreshStatus(data.status);
      if (!res.ok) {
        setMt5Msg({ ok: false, text: data.error || 'Bridge connection failed.' });
      } else {
        setMt5Msg({ ok: true, text: 'MetaTrader 5 Bridge verified and connected (Read-Only).' });
      }
    } finally {
      setTestingMt5(false);
    }
  };

  const handleDisconnectMt5 = async () => {
    const res = await authFetch('/api/integrations/mt5/disconnect', { method: 'POST' });
    const data = (await res.json()) as { status: IntegrationStatus };
    onRefreshStatus(data.status);
    setMt5Msg({ ok: true, text: 'Disconnected bridge. Workspace switched to Demo Feed.' });
  };

  const handleSaveAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setAiMsg(null);
    const res = await authFetch('/api/integrations/ai/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        activeProvider: provider,
        activeModel: model,
        groqApiKey: groqKey || undefined,
        openrouterApiKey: openrouterKey || undefined,
        ollamaUrl,
      }),
    });
    const data = (await res.json()) as { status?: IntegrationStatus; error?: string };
    if (!res.ok) {
      setAiMsg(data.error || 'Failed to update AI settings.');
      return;
    }
    if (data.status) onRefreshStatus(data.status);
    setGroqKey('');
    setOpenrouterKey('');
    setAiMsg('AI provider configuration updated on backend.');
  };

  const handleToggleTV = async () => {
    const res = await authFetch('/api/integrations/market/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tradingViewWidgetEnabled: !status.marketData.tradingViewWidgetEnabled }),
    });
    const data = (await res.json()) as { status: IntegrationStatus };
    onRefreshStatus(data.status);
  };

  const handleProviderChange = (p: AIProviderId) => {
    setProvider(p);
    if (p === 'gemini') setModel('gemini-4-hydrogen');
    else if (p === 'groq') setModel('llama-3.3-70b-versatile');
    else if (p === 'openrouter') setModel('meta-llama/llama-3.3-70b-instruct:free');
    else setModel('llama3.1');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      {/* MetaTrader 5 Bridge */}
      <div className="lg:col-span-6 bg-[#171822] border border-[#272833] rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-[#272833] pb-2">
          <div className="flex items-center gap-2">
            <Plug className="w-4 h-4 text-[#6EE7A0]" />
            <h3 className="text-xs font-semibold text-[#F1F1F5]">MetaTrader 5 Read-Only Bridge</h3>
          </div>
          <span
            className={`text-[11px] flex items-center gap-1 ${
              status.mt5.connected ? 'text-[#6EE7A0]' : 'text-[#9294A3]'
            }`}
          >
            {status.mt5.connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {status.mt5.connected ? 'Connected' : 'Demo Feed Active'}
          </span>
        </div>

        <p className="text-[11px] text-[#9294A3]">
          Connect an HTTPS MetaTrader 5 telemetry bridge to stream live OHLC prices and closed account ledger history. Credentials are verified on the backend and never exposed in browser storage.
        </p>

        <form onSubmit={handleTestMt5} className="space-y-2.5 text-xs">
          <label className="block">
            <span className="text-[11px] text-[#9294A3] block mb-1">Bridge HTTPS Endpoint</span>
            <input
              type="url"
              value={bridgeUrl}
              onChange={(e) => setBridgeUrl(e.target.value)}
              placeholder="https://mt5-bridge.yourdomain.com"
              className="w-full h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5]"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] text-[#9294A3] block mb-1">Account ID</span>
              <input
                type="text"
                value={accountId}
                onChange={(e) => setAccountId(e.target.value)}
                placeholder="e.g. 510924"
                className="w-full h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] font-mono"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-[#9294A3] block mb-1">Bridge Token (Read-Only)</span>
              <input
                type="password"
                value={bridgeToken}
                onChange={(e) => setBridgeToken(e.target.value)}
                placeholder="Stored on server"
                className="w-full h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5]"
              />
            </label>
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={testingMt5}
              className="h-8 px-3 bg-[#6EE7A0] text-[#0D0E16] font-semibold rounded text-xs disabled:opacity-50"
            >
              {testingMt5 ? 'Verifying...' : 'Verify & Connect MT5'}
            </button>
            {status.mt5.connected && (
              <button
                type="button"
                onClick={handleDisconnectMt5}
                className="h-8 px-3 bg-[#14151E] border border-[#272833] text-[#EC5366] rounded text-xs"
              >
                Disconnect
              </button>
            )}
          </div>
        </form>

        {mt5Msg && (
          <div
            className={`p-2.5 rounded border text-[11px] ${
              mt5Msg.ok
                ? 'bg-[#6EE7A0]/10 border-[#6EE7A0]/30 text-[#6EE7A0]'
                : 'bg-[#EC5366]/10 border-[#EC5366]/30 text-[#EC5366]'
            }`}
          >
            {mt5Msg.text}
          </div>
        )}

        {/* Official TradingView Widget Toggle */}
        <div className="pt-3 border-t border-[#272833] flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-[#F1F1F5]">Official TradingView Market Widget</div>
            <div className="text-[11px] text-[#9294A3]">
              Enable permitted TradingView embed widget inside Market Intelligence.
            </div>
          </div>
          <input
            type="checkbox"
            checked={status.marketData.tradingViewWidgetEnabled}
            onChange={handleToggleTV}
            className="accent-[#A78BFA] w-4 h-4 cursor-pointer"
          />
        </div>
      </div>

      {/* AI Provider Integrations */}
      <div className="lg:col-span-6 bg-[#171822] border border-[#272833] rounded-lg p-4 space-y-3">
        <div className="flex items-center justify-between border-b border-[#272833] pb-2">
          <div className="flex items-center gap-2">
            <Bot className="w-4 h-4 text-[#A78BFA]" />
            <h3 className="text-xs font-semibold text-[#F1F1F5]">AI Analyst Provider Routing</h3>
          </div>
          <span className="text-[11px] font-mono text-[#A78BFA]">
            Active: {status.ai.activeProvider.toUpperCase()}
          </span>
        </div>

        <form onSubmit={handleSaveAi} className="space-y-3 text-xs">
          <div className="grid grid-cols-4 gap-1.5">
            {(['gemini', 'groq', 'openrouter', 'ollama'] as AIProviderId[]).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => handleProviderChange(p)}
                className={`h-8 rounded border font-mono text-[11px] transition-colors ${
                  provider === p
                    ? 'bg-[#A78BFA]/20 border-[#A78BFA] text-[#F1F1F5] font-semibold'
                    : 'bg-[#0D0E16] border-[#272833] text-[#9294A3]'
                }`}
              >
                {p.toUpperCase()}
              </button>
            ))}
          </div>

          <label className="block">
            <span className="text-[11px] text-[#9294A3] block mb-1">Model Identifier</span>
            {provider === 'gemini' ? (
              <select
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] font-mono"
              >
                <option value="gemini-4-hydrogen">gemini-4-hydrogen (Recommended)</option>
                <option value="gemini-3.1-flash-lite">gemini-3.1-flash-lite (Low Latency)</option>
              </select>
            ) : (
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                className="w-full h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] font-mono"
              />
            )}
          </label>

          {provider === 'gemini' && (
            <div className="p-2.5 bg-[#14151E] border border-[#272833] rounded flex items-center justify-between">
              <span className="text-[11px] text-[#9294A3]">
                Gemini credentials are managed securely via <strong className="text-[#F1F1F5]">Settings &gt; Secrets</strong> on the backend.
              </span>
              <span
                className={`text-[11px] font-medium flex items-center gap-1 shrink-0 ${
                  status.ai.geminiServerConfigured ? 'text-[#6EE7A0]' : 'text-[#EC5366]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {status.ai.geminiServerConfigured ? 'Configured' : 'Not Set'}
              </span>
            </div>
          )}

          {provider === 'groq' && (
            <label className="block">
              <span className="text-[11px] text-[#9294A3] block mb-1">
                Groq Session Key ({status.ai.groqConfigured ? 'Configured on server' : 'Not set'})
              </span>
              <input
                type="password"
                value={groqKey}
                onChange={(e) => setGroqKey(e.target.value)}
                placeholder="Enter Groq key (held on server only)"
                className="w-full h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5]"
              />
            </label>
          )}

          {provider === 'openrouter' && (
            <label className="block">
              <span className="text-[11px] text-[#9294A3] block mb-1">
                OpenRouter Session Key ({status.ai.openrouterConfigured ? 'Configured on server' : 'Not set'})
              </span>
              <input
                type="password"
                value={openrouterKey}
                onChange={(e) => setOpenrouterKey(e.target.value)}
                placeholder="Enter OpenRouter key (held on server only)"
                className="w-full h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5]"
              />
            </label>
          )}

          {provider === 'ollama' && (
            <label className="block">
              <span className="text-[11px] text-[#9294A3] block mb-1">Ollama Local Endpoint URL</span>
              <input
                type="url"
                value={ollamaUrl}
                onChange={(e) => setOllamaUrl(e.target.value)}
                placeholder="http://127.0.0.1:11434"
                className="w-full h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] font-mono"
              />
            </label>
          )}

          <button
            type="submit"
            className="h-8 px-3 bg-[#A78BFA] text-[#0D0E16] font-semibold rounded text-xs"
          >
            Save AI Provider Settings
          </button>
        </form>

        {aiMsg && (
          <div className="p-2 bg-[#A78BFA]/10 border border-[#A78BFA]/30 rounded text-[11px] text-[#F1F1F5]">
            {aiMsg}
          </div>
        )}
      </div>
    </div>
  );
};

/* 6. SETTINGS VIEW */
export const SettingsView: React.FC<{
  defaultTimeframe: Timeframe;
  onChangeDefaultTimeframe: (tf: Timeframe) => void;
  maxDailyDrawdownPct: number;
  onChangeMaxDrawdown: (pct: number) => void;
  readOnlyMode: boolean;
  onChangeReadOnlyMode: (val: boolean) => void;
}> = ({
  defaultTimeframe,
  onChangeDefaultTimeframe,
  maxDailyDrawdownPct,
  onChangeMaxDrawdown,
  readOnlyMode,
  onChangeReadOnlyMode,
}) => {
  const [confirmUnlock, setConfirmUnlock] = useState(false);

  return (
    <div className="max-w-3xl bg-[#171822] border border-[#272833] rounded-lg p-4 space-y-4 text-xs">
      <div className="border-b border-[#272833] pb-2">
        <h3 className="text-sm font-semibold text-[#F1F1F5]">Workspace Preferences &amp; Safety Controls</h3>
        <p className="text-[11px] text-[#9294A3] mt-0.5">
          Configure terminal defaults, drawdown guardrails, and execution mode permissions.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block">
          <span className="text-[11px] text-[#9294A3] block mb-1">Default Chart Timeframe</span>
          <select
            value={defaultTimeframe}
            onChange={(e) => onChangeDefaultTimeframe(e.target.value as Timeframe)}
            className="w-full h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] font-mono"
          >
            {(['1M', '5M', '15M', '1H', '4H', '1D'] as Timeframe[]).map((tf) => (
              <option key={tf} value={tf}>
                {tf}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="text-[11px] text-[#9294A3] block mb-1">Max Daily Drawdown Alert (%)</span>
          <input
            type="number"
            step="0.5"
            min="0.5"
            max="25"
            value={maxDailyDrawdownPct}
            onChange={(e) => onChangeMaxDrawdown(Math.max(0.5, Number(e.target.value) || 5))}
            className="w-full h-8 px-2.5 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] font-mono"
          />
        </label>
      </div>

      <div className="p-3 bg-[#14151E] border border-[#272833] rounded-md space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-semibold text-[#F1F1F5] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#6EE7A0]" />
              <span>Read-Only Trading Mode (Recommended Default)</span>
            </div>
            <p className="text-[11px] text-[#9294A3] mt-0.5">
              Prevents live broker order placement and autonomous AI trade execution.
            </p>
          </div>
          {readOnlyMode ? (
            <button
              type="button"
              onClick={() => setConfirmUnlock(true)}
              className="h-7 px-2.5 bg-[#171822] border border-[#272833] rounded text-[11px] text-[#9294A3] hover:text-[#F1F1F5]"
            >
              Request Unlock
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onChangeReadOnlyMode(true)}
              className="h-7 px-2.5 bg-[#6EE7A0] text-[#0D0E16] font-semibold rounded text-[11px]"
            >
              Restore Read-Only
            </button>
          )}
        </div>

        {confirmUnlock && (
          <div className="p-2.5 bg-[#EC5366]/10 border border-[#EC5366]/40 rounded space-y-2">
            <div className="flex items-start gap-2 text-[11px] text-[#EC5366]">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Explicit authorization required: disabling Read-Only mode only unlocks manual paper simulation controls in this workspace. Autonomous AI trading remains disabled.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onChangeReadOnlyMode(false);
                  setConfirmUnlock(false);
                }}
                className="h-7 px-2.5 bg-[#EC5366] text-white font-semibold rounded text-[11px]"
              >
                Authorize Paper Unlock
              </button>
              <button
                type="button"
                onClick={() => setConfirmUnlock(false)}
                className="h-7 px-2.5 bg-[#171822] border border-[#272833] text-[#F1F1F5] rounded text-[11px]"
              >
                Keep Read-Only
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
