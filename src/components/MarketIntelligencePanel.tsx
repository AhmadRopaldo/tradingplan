import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Minus,
  ExternalLink,
} from 'lucide-react';
import type {
  InstrumentCategory,
  InstrumentQuote,
  MarketConditionFilter,
  SymbolCode,
} from '../types/trading';
import { formatPrice, formatTimestampCompact } from '../utils/tradingMath';

interface MarketIntelligencePanelProps {
  quotes: InstrumentQuote[];
  activeSymbol: SymbolCode;
  onSelectSymbol: (sym: SymbolCode) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  tradingViewEnabled: boolean;
  heightPx?: number;
  expandedView?: boolean;
}

const CATEGORIES: InstrumentCategory[] = ['All', 'Metals', 'FX', 'Crypto', 'Indices'];
const CONDITIONS: MarketConditionFilter[] = ['All', 'Bullish', 'Bearish', 'High Vol'];

const INSTRUMENT_GLYPHS: Record<SymbolCode, { code: string; accent: string }> = {
  XAUUSD: { code: 'Au', accent: '#F59E0B' },
  EURUSD: { code: '€$', accent: '#60A5FA' },
  GBPUSD: { code: '£$', accent: '#818CF8' },
  USDJPY: { code: '$¥', accent: '#38BDF8' },
  BTCUSD: { code: '₿', accent: '#FBBF24' },
  ETHUSD: { code: 'Ξ', accent: '#A78BFA' },
  NASDAQ: { code: 'NQ', accent: '#6EE7A0' },
  DXY: { code: 'DX', accent: '#9294A3' },
};

const MiniSparkline: React.FC<{ values: number[]; positive: boolean }> = ({ values, positive }) => {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 52;
  const h = 18;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * w;
      const y = h - ((v - min) / span) * (h - 4) - 2;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0" aria-hidden="true">
      <polyline
        fill="none"
        stroke={positive ? '#6EE7A0' : '#EC5366'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
      />
    </svg>
  );
};

const OfficialTradingViewWidget: React.FC = () => {
  const hostRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    el.innerHTML = '';
    const script = document.createElement('script');
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-market-overview.js';
    script.type = 'text/javascript';
    script.async = true;
    script.innerHTML = JSON.stringify({
      colorTheme: 'dark',
      dateRange: '1D',
      showChart: false,
      locale: 'en',
      width: '100%',
      height: '380',
      largeChartUrl: '',
      isTransparent: true,
      showSymbolLogo: true,
      tabs: [
        {
          title: 'Macro & FX',
          symbols: [
            { s: 'OANDA:XAUUSD', d: 'Gold' },
            { s: 'FX:EURUSD', d: 'EUR/USD' },
            { s: 'FX:GBPUSD', d: 'GBP/USD' },
            { s: 'FX:USDJPY', d: 'USD/JPY' },
            { s: 'BITSTAMP:BTCUSD', d: 'Bitcoin' },
            { s: 'CAPITALCOM:US100', d: 'US Tech 100' },
          ],
        },
      ],
    });
    el.appendChild(script);
    return () => {
      el.innerHTML = '';
    };
  }, []);

  return (
    <div className="w-full h-[380px] overflow-hidden bg-[#14151E] rounded-md border border-[#272833]">
      <div ref={hostRef} className="tradingview-widget-container w-full h-full" />
    </div>
  );
};

export const MarketIntelligencePanel: React.FC<MarketIntelligencePanelProps> = ({
  quotes,
  activeSymbol,
  onSelectSymbol,
  collapsed,
  onToggleCollapse,
  tradingViewEnabled,
  heightPx = 468,
  expandedView = false,
}) => {
  const [category, setCategory] = useState<InstrumentCategory>('All');
  const [condition, setCondition] = useState<MarketConditionFilter>('All');
  const [widgetMode, setWidgetMode] = useState(false);

  const filtered = useMemo(() => {
    return quotes.filter((q) => {
      if (category !== 'All' && q.category !== category) return false;
      if (condition === 'Bullish' && q.trend !== 'Bullish') return false;
      if (condition === 'Bearish' && q.trend !== 'Bearish') return false;
      if (condition === 'High Vol' && q.volatility !== 'Elevated') return false;
      return true;
    });
  }, [quotes, category, condition]);

  return (
    <section
      className="bg-[#171822] border border-[#272833] rounded-lg flex flex-col overflow-hidden"
      style={!collapsed && !expandedView ? { height: `${heightPx}px` } : undefined}
    >
      {/* Header */}
      <div className="px-3 py-2 bg-[#14151E] border-b border-[#272833] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <h2 className="text-xs font-semibold text-[#F1F1F5] whitespace-nowrap">
            Market Intelligence
          </h2>
          {!expandedView && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand market intelligence' : 'Collapse market intelligence'}
              className="text-[#9294A3] hover:text-[#F1F1F5] p-0.5 rounded"
            >
              {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {tradingViewEnabled && (
            <button
              type="button"
              onClick={() => setWidgetMode((v) => !v)}
              className="h-6 px-2 rounded bg-[#0D0E16] border border-[#272833] text-[10px] text-[#9294A3] hover:text-[#F1F1F5] flex items-center gap-1"
            >
              <ExternalLink className="w-3 h-3" />
              <span>{widgetMode ? 'Scanner' : 'TV Widget'}</span>
            </button>
          )}
          <span className="text-[10px] text-[#9294A3] whitespace-nowrap">
            {quotes[0]?.source ?? 'Demo Feed'}
          </span>
        </div>
      </div>

      {!collapsed && (
        <>
          {/* Filters */}
          {!widgetMode && (
            <div className="px-2.5 py-1.5 bg-[#14151E]/50 border-b border-[#272833] flex items-center justify-between gap-2 flex-wrap shrink-0">
              <div className="flex items-center gap-0.5 bg-[#0D0E16] p-0.5 rounded border border-[#272833]">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-1.5 py-0.5 rounded text-[10px] transition-colors ${
                      category === cat
                        ? 'bg-[#272833] text-[#F1F1F5] font-medium'
                        : 'text-[#9294A3] hover:text-[#F1F1F5]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <select
                value={condition}
                onChange={(e) => setCondition(e.target.value as MarketConditionFilter)}
                aria-label="Filter by market condition"
                className="h-6 px-1.5 bg-[#0D0E16] border border-[#272833] rounded text-[10px] text-[#F1F1F5] focus:outline-none focus:border-[#A78BFA]"
              >
                {CONDITIONS.map((cond) => (
                  <option key={cond} value={cond}>
                    {cond === 'All' ? 'Condition: All' : cond}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Scanner List or TradingView Widget */}
          {widgetMode && tradingViewEnabled ? (
            <div className="p-2 flex-1 overflow-y-auto">
              <OfficialTradingViewWidget />
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto divide-y divide-[#272833]">
              {filtered.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#9294A3]">
                  No instruments match the active category and condition filters.
                </div>
              ) : (
                filtered.map((item) => {
                  const isSelected = item.symbol === activeSymbol;
                  const positive = item.changePct >= 0;
                  const glyph = INSTRUMENT_GLYPHS[item.symbol];

                  return (
                    <button
                      key={item.symbol}
                      type="button"
                      onClick={() => onSelectSymbol(item.symbol)}
                      className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 transition-colors hover:bg-[#1D1F2C] ${
                        isSelected ? 'bg-[#1B1D2A]' : ''
                      }`}
                    >
                      {/* Left: Instrument Icon + Symbol + Meta */}
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-7 h-7 rounded-md bg-[#14151E] border border-[#272833] flex items-center justify-center text-[11px] font-mono font-bold shrink-0"
                          style={{ color: glyph.accent }}
                        >
                          {glyph.code}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-mono font-semibold text-[#F1F1F5]">
                              {item.symbol}
                            </span>
                            <span className="text-[10px] text-[#9294A3]">·</span>
                            <span
                              className={`text-[10px] flex items-center gap-0.5 ${
                                item.trend === 'Bullish'
                                  ? 'text-[#6EE7A0]'
                                  : item.trend === 'Bearish'
                                    ? 'text-[#EC5366]'
                                    : 'text-[#9294A3]'
                              }`}
                            >
                              {item.trend === 'Bullish' ? (
                                <ArrowUpRight className="w-2.5 h-2.5" />
                              ) : item.trend === 'Bearish' ? (
                                <ArrowDownRight className="w-2.5 h-2.5" />
                              ) : (
                                <Minus className="w-2.5 h-2.5" />
                              )}
                              {item.trend}
                            </span>
                          </div>
                          <div className="text-[10px] text-[#9294A3] truncate">
                            Vol: {item.volatility} · {item.source} · {formatTimestampCompact(item.updatedAt)}
                          </div>
                        </div>
                      </div>

                      {/* Middle: Sparkline */}
                      <div className="hidden sm:block">
                        <MiniSparkline values={item.sparkline} positive={positive} />
                      </div>

                      {/* Right: Price & Change */}
                      <div className="text-right font-mono tabular-nums shrink-0">
                        <div className="text-xs font-semibold text-[#F1F1F5]">
                          {formatPrice(item.price, item.symbol)}
                        </div>
                        <div
                          className={`text-[10px] font-medium ${
                            positive ? 'text-[#6EE7A0]' : 'text-[#EC5366]'
                          }`}
                        >
                          {positive ? '+' : ''}
                          {item.changePct.toFixed(2)}%
                        </div>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
};
