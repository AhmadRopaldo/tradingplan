import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  type UTCTimestamp,
} from 'lightweight-charts';
import {
  Activity,
  Bot,
  ChevronDown,
  Crosshair,
  Eraser,
  Layers,
  Maximize2,
  Minimize2,
  Minus,
  SlidersHorizontal,
  TrendingUp,
  ZoomIn,
  ZoomOut,
  RotateCcw,
} from 'lucide-react';
import type {
  AIAnalysisResult,
  CandlePoint,
  ChartDrawingLine,
  InstrumentQuote,
  SymbolCode,
  Timeframe,
  TradeRecord,
} from '../types/trading';
import {
  calculateBollinger,
  calculateEMA,
  calculateRSI,
  calculateSMA,
  detectSupportResistance,
  formatPrice,
} from '../utils/tradingMath';

interface TradingChartPanelProps {
  symbol: SymbolCode;
  onSelectSymbol: (sym: SymbolCode) => void;
  timeframe: Timeframe;
  onSelectTimeframe: (tf: Timeframe) => void;
  quotes: InstrumentQuote[];
  candles: CandlePoint[];
  loading: boolean;
  sourceLabel: string;
  isDemo: boolean;
  trades: TradeRecord[];
  aiAnalysis: AIAnalysisResult | null;
  showAiOverlay: boolean;
  onToggleAiOverlay: () => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  heightPx?: number;
}

const TIMEFRAMES: Timeframe[] = ['1M', '5M', '15M', '1H', '4H', '1D'];

type DrawingTool = 'crosshair' | 'hline' | 'trend';

interface IndicatorState {
  ema20: boolean;
  ema50: boolean;
  sma200: boolean;
  bollinger: boolean;
  rsi: boolean;
  volume: boolean;
}

export const TradingChartPanel: React.FC<TradingChartPanelProps> = ({
  symbol,
  onSelectSymbol,
  timeframe,
  onSelectTimeframe,
  quotes,
  candles,
  loading,
  sourceLabel,
  isDemo,
  trades,
  aiAnalysis,
  showAiOverlay,
  onToggleAiOverlay,
  isFullscreen,
  onToggleFullscreen,
  heightPx = 390,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const priceLinesRef = useRef<IPriceLine[]>([]);
  const overlaySeriesRef = useRef<Array<ISeriesApi<'Line' | 'Histogram'>>>([]);

  const [symbolMenuOpen, setSymbolMenuOpen] = useState(false);
  const [indMenuOpen, setIndMenuOpen] = useState(false);
  const [indicators, setIndicators] = useState<IndicatorState>({
    ema20: true,
    ema50: true,
    sma200: false,
    bollinger: false,
    rsi: false,
    volume: true,
  });
  const [showSR, setShowSR] = useState(true);
  const [showTradeMarkers, setShowTradeMarkers] = useState(true);
  const [drawingTool, setDrawingTool] = useState<DrawingTool>('crosshair');
  const [drawings, setDrawings] = useState<ChartDrawingLine[]>([]);
  const [pendingTrendPoint, setPendingTrendPoint] = useState<{ time: number; price: number } | null>(null);
  const [crosshairBar, setCrosshairBar] = useState<CandlePoint | null>(null);

  const symbolMenuRef = useRef<HTMLDivElement>(null);
  const indMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeMenus = (e: MouseEvent) => {
      const target = e.target as Node;
      if (symbolMenuRef.current && !symbolMenuRef.current.contains(target)) setSymbolMenuOpen(false);
      if (indMenuRef.current && !indMenuRef.current.contains(target)) setIndMenuOpen(false);
    };
    document.addEventListener('mousedown', closeMenus);
    return () => document.removeEventListener('mousedown', closeMenus);
  }, []);

  const activeQuote = useMemo(
    () => quotes.find((q) => q.symbol === symbol) ?? quotes[0],
    [quotes, symbol]
  );

  const latestBar = crosshairBar ?? candles[candles.length - 1] ?? null;

  // Clear drawings when symbol changes
  useEffect(() => {
    setDrawings([]);
    setPendingTrendPoint(null);
  }, [symbol]);

  // Initialize Lightweight Chart instance once
  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: '#171822' },
        textColor: '#9294A3',
        fontFamily: 'JetBrains Mono, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#1E202D' },
        horzLines: { color: '#1E202D' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#4B4E63', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#272833' },
        horzLine: { color: '#4B4E63', width: 1, style: LineStyle.Dashed, labelBackgroundColor: '#272833' },
      },
      rightPriceScale: {
        borderColor: '#272833',
        scaleMargins: { top: 0.08, bottom: 0.16 },
      },
      timeScale: {
        borderColor: '#272833',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { mouseWheel: true, pinch: true, axisPressedMouseMove: true },
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#6EE7A0',
      downColor: '#EC5366',
      borderVisible: false,
      wickUpColor: '#6EE7A0',
      wickDownColor: '#EC5366',
    });

    const markersPlugin = createSeriesMarkers(candleSeries, []);

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    markersPluginRef.current = markersPlugin;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        if (width > 0 && height > 0) {
          chart.applyOptions({ width, height });
        }
      }
    });
    ro.observe(containerRef.current);

    return () => {
      ro.disconnect();
      markersPlugin.detach();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      markersPluginRef.current = null;
      overlaySeriesRef.current = [];
      priceLinesRef.current = [];
    };
  }, []);

  // Crosshair & drawing click handler
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    if (!chart || !candleSeries) return;

    const onCrosshairMove = (param: { time?: Time; seriesData: Map<unknown, unknown> }) => {
      if (!param.time) {
        setCrosshairBar(null);
        return;
      }
      const bar = param.seriesData.get(candleSeries) as
        | { open: number; high: number; low: number; close: number }
        | undefined;
      if (bar) {
        const matched = candles.find((c) => c.time === Number(param.time));
        setCrosshairBar(
          matched ?? {
            time: Number(param.time),
            open: bar.open,
            high: bar.high,
            low: bar.low,
            close: bar.close,
            volume: 0,
          }
        );
      }
    };

    const onClick = (param: { time?: Time; point?: { x: number; y: number } }) => {
      if (!param.point || drawingTool === 'crosshair') return;
      const clickedPrice = candleSeries.coordinateToPrice(param.point.y);
      if (clickedPrice === null) return;

      if (drawingTool === 'hline') {
        const rounded = Number(clickedPrice.toFixed(activeQuote?.decimals ?? 2));
        setDrawings((prev) => [
          ...prev,
          {
            id: `hl-${Date.now()}`,
            type: 'horizontal',
            price: rounded,
            label: `Level ${rounded}`,
            color: '#F59E0B',
          },
        ]);
        setDrawingTool('crosshair');
      } else if (drawingTool === 'trend') {
        const t = param.time ? Number(param.time) : candles[candles.length - 1]?.time ?? 0;
        const p = Number(clickedPrice.toFixed(activeQuote?.decimals ?? 2));
        if (!pendingTrendPoint) {
          setPendingTrendPoint({ time: t, price: p });
        } else {
          const [t1, p1, t2, p2] =
            pendingTrendPoint.time <= t
              ? [pendingTrendPoint.time, pendingTrendPoint.price, t, p]
              : [t, p, pendingTrendPoint.time, pendingTrendPoint.price];
          if (t1 !== t2) {
            setDrawings((prev) => [
              ...prev,
              {
                id: `tr-${Date.now()}`,
                type: 'trend',
                price: p1,
                priceEnd: p2,
                timeStart: t1,
                timeEnd: t2,
                label: 'Trendline',
                color: '#38BDF8',
              },
            ]);
          }
          setPendingTrendPoint(null);
          setDrawingTool('crosshair');
        }
      }
    };

    chart.subscribeCrosshairMove(onCrosshairMove as never);
    chart.subscribeClick(onClick as never);

    return () => {
      chart.unsubscribeCrosshairMove(onCrosshairMove as never);
      chart.unsubscribeClick(onClick as never);
    };
  }, [candles, drawingTool, pendingTrendPoint, activeQuote?.decimals]);

  // Render candles, indicators, price lines, and trade markers
  useEffect(() => {
    const chart = chartRef.current;
    const candleSeries = candleSeriesRef.current;
    const markersPlugin = markersPluginRef.current;
    if (!chart || !candleSeries || !markersPlugin || candles.length === 0) return;

    const precision = activeQuote?.decimals ?? 2;
    const minMove = Number((1 / Math.pow(10, precision)).toFixed(precision));

    candleSeries.applyOptions({
      priceFormat: {
        type: 'price',
        precision,
        minMove,
      },
    });

    candleSeries.setData(
      candles.map((c) => ({
        time: c.time as UTCTimestamp,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      }))
    );

    // Clear previous overlay series
    for (const s of overlaySeriesRef.current) {
      try {
        chart.removeSeries(s);
      } catch {
        // ignore if already detached
      }
    }
    overlaySeriesRef.current = [];

    // Clear previous price lines
    for (const line of priceLinesRef.current) {
      try {
        candleSeries.removePriceLine(line);
      } catch {
        // ignore
      }
    }
    priceLinesRef.current = [];

    // Volume
    if (indicators.volume) {
      const volSeries = chart.addSeries(HistogramSeries, {
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume',
      });
      chart.priceScale('volume').applyOptions({
        scaleMargins: { top: 0.84, bottom: 0 },
      });
      volSeries.setData(
        candles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color: c.close >= c.open ? 'rgba(110, 231, 160, 0.22)' : 'rgba(236, 83, 102, 0.22)',
        }))
      );
      overlaySeriesRef.current.push(volSeries);
    }

    // EMA 20
    if (indicators.ema20) {
      const ema20 = chart.addSeries(LineSeries, {
        color: '#60A5FA',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      ema20.setData(calculateEMA(candles, 20).map((d) => ({ time: d.time as UTCTimestamp, value: d.value })));
      overlaySeriesRef.current.push(ema20);
    }

    // EMA 50
    if (indicators.ema50) {
      const ema50 = chart.addSeries(LineSeries, {
        color: '#F59E0B',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      ema50.setData(calculateEMA(candles, 50).map((d) => ({ time: d.time as UTCTimestamp, value: d.value })));
      overlaySeriesRef.current.push(ema50);
    }

    // SMA 200
    if (indicators.sma200) {
      const sma200 = chart.addSeries(LineSeries, {
        color: '#E879F9',
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      sma200.setData(calculateSMA(candles, 200).map((d) => ({ time: d.time as UTCTimestamp, value: d.value })));
      overlaySeriesRef.current.push(sma200);
    }

    // Bollinger Bands
    if (indicators.bollinger) {
      const bb = calculateBollinger(candles, 20, 2);
      const bbUpper = chart.addSeries(LineSeries, {
        color: 'rgba(146, 148, 163, 0.55)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      const bbLower = chart.addSeries(LineSeries, {
        color: 'rgba(146, 148, 163, 0.55)',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      bbUpper.setData(bb.upper.map((d) => ({ time: d.time as UTCTimestamp, value: d.value })));
      bbLower.setData(bb.lower.map((d) => ({ time: d.time as UTCTimestamp, value: d.value })));
      overlaySeriesRef.current.push(bbUpper, bbLower);
    }

    // RSI (14) in sub-pane 1
    if (indicators.rsi) {
      const rsiSeries = chart.addSeries(
        LineSeries,
        {
          color: '#A78BFA',
          lineWidth: 1,
          priceLineVisible: false,
        },
        1
      );
      rsiSeries.setData(calculateRSI(candles, 14).map((d) => ({ time: d.time as UTCTimestamp, value: d.value })));
      overlaySeriesRef.current.push(rsiSeries);
    }

    // Support & Resistance automated levels
    if (showSR) {
      const sr = detectSupportResistance(candles);
      sr.supports.forEach((lvl, i) => {
        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: lvl,
            color: 'rgba(110, 231, 160, 0.45)',
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: `S${i + 1}`,
          })
        );
      });
      sr.resistances.forEach((lvl, i) => {
        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: lvl,
            color: 'rgba(236, 83, 102, 0.45)',
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: `R${i + 1}`,
          })
        );
      });
    }

    // Custom Drawings (Horizontal Lines & Trendlines)
    for (const d of drawings) {
      if (d.type === 'horizontal') {
        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: d.price,
            color: d.color,
            lineWidth: 1,
            lineStyle: LineStyle.Solid,
            axisLabelVisible: true,
            title: d.label,
          })
        );
      } else if (d.type === 'trend' && d.timeStart && d.timeEnd && d.priceEnd !== undefined) {
        const trendSeries = chart.addSeries(LineSeries, {
          color: d.color,
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: false,
        });
        trendSeries.setData([
          { time: d.timeStart as UTCTimestamp, value: d.price },
          { time: d.timeEnd as UTCTimestamp, value: d.priceEnd },
        ]);
        overlaySeriesRef.current.push(trendSeries);
      }
    }

    // AI Overlay Levels (strictly distinguished in #A78BFA and labeled AI Overlay)
    if (showAiOverlay && aiAnalysis && aiAnalysis.symbol === symbol) {
      aiAnalysis.supportLevels.forEach((lvl, idx) => {
        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: lvl,
            color: '#A78BFA',
            lineWidth: 1,
            lineStyle: LineStyle.LargeDashed,
            axisLabelVisible: true,
            title: `AI Sup ${idx + 1}`,
          })
        );
      });
      aiAnalysis.resistanceLevels.forEach((lvl, idx) => {
        priceLinesRef.current.push(
          candleSeries.createPriceLine({
            price: lvl,
            color: '#C084FC',
            lineWidth: 1,
            lineStyle: LineStyle.LargeDashed,
            axisLabelVisible: true,
            title: `AI Res ${idx + 1}`,
          })
        );
      });
    }

    // Trade Entry & Exit Markers
    if (showTradeMarkers) {
      const firstTime = candles[0].time;
      const lastTime = candles[candles.length - 1].time;
      const findNearestCandleTime = (isoTime: string): UTCTimestamp | null => {
        const sec = Math.floor(new Date(isoTime).getTime() / 1000);
        if (sec < firstTime - 86400 || sec > lastTime + 86400) return null;
        let best = candles[0].time;
        let bestDiff = Math.abs(candles[0].time - sec);
        for (const c of candles) {
          const diff = Math.abs(c.time - sec);
          if (diff < bestDiff) {
            bestDiff = diff;
            best = c.time;
          }
        }
        return best as UTCTimestamp;
      };

      const markers: SeriesMarker<Time>[] = [];
      for (const t of trades) {
        if (t.symbol !== symbol) continue;
        const entryT = findNearestCandleTime(t.openTime);
        if (entryT) {
          markers.push({
            time: entryT,
            position: t.side === 'BUY' ? 'belowBar' : 'aboveBar',
            color: t.side === 'BUY' ? '#6EE7A0' : '#EC5366',
            shape: t.side === 'BUY' ? 'arrowUp' : 'arrowDown',
            text: `${t.side} ${t.lotSize}`,
          });
        }
        if (t.closeTime) {
          const exitT = findNearestCandleTime(t.closeTime);
          if (exitT) {
            markers.push({
              time: exitT,
              position: t.side === 'BUY' ? 'aboveBar' : 'belowBar',
              color: t.netPnl >= 0 ? '#6EE7A0' : '#EC5366',
              shape: 'circle',
              text: `Exit ${t.netPnl >= 0 ? '+' : ''}$${Math.round(t.netPnl)}`,
            });
          }
        }
      }
      markers.sort((a, b) => Number(a.time) - Number(b.time));
      markersPlugin.setMarkers(markers);
    } else {
      markersPlugin.setMarkers([]);
    }

    chart.timeScale().fitContent();
  }, [candles, indicators, showSR, showTradeMarkers, trades, symbol, drawings, showAiOverlay, aiAnalysis, activeQuote?.decimals]);

  const handleZoom = (factor: number) => {
    const chart = chartRef.current;
    if (!chart) return;
    const range = chart.timeScale().getVisibleLogicalRange();
    if (!range) return;
    const center = (range.from + range.to) / 2;
    const halfSpan = ((range.to - range.from) / 2) * factor;
    chart.timeScale().setVisibleLogicalRange({
      from: center - halfSpan,
      to: center + halfSpan,
    });
  };

  return (
    <section
      className={`bg-[#171822] border border-[#272833] rounded-lg flex flex-col overflow-hidden ${
        isFullscreen ? 'fixed inset-2 z-50 shadow-2xl' : ''
      }`}
    >
      {/* Chart Top Header: Instrument, Price, Bid/Ask, Timeframes */}
      <div className="px-3 py-2 bg-[#14151E] border-b border-[#272833] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Symbol Selector */}
          <div ref={symbolMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setSymbolMenuOpen((v) => !v)}
              className="h-7 px-2.5 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded-md flex items-center gap-1.5 text-xs font-semibold text-[#F1F1F5] transition-colors"
            >
              <span className="font-mono">{symbol}</span>
              <ChevronDown className="w-3.5 h-3.5 text-[#9294A3]" />
            </button>
            {symbolMenuOpen && (
              <div className="absolute left-0 mt-1 w-64 bg-[#171822] border border-[#272833] rounded-lg shadow-xl py-1 z-40">
                {quotes.map((q) => (
                  <button
                    key={q.symbol}
                    type="button"
                    onClick={() => {
                      onSelectSymbol(q.symbol);
                      setSymbolMenuOpen(false);
                    }}
                    className={`w-full px-3 py-1.5 flex items-center justify-between text-xs hover:bg-[#1E202C] ${
                      q.symbol === symbol ? 'bg-[#1D1F2D]' : ''
                    }`}
                  >
                    <div className="flex flex-col items-start">
                      <span className="font-mono font-semibold text-[#F1F1F5]">{q.symbol}</span>
                      <span className="text-[10px] text-[#9294A3]">{q.category}</span>
                    </div>
                    <div className="font-mono tabular-nums text-right">
                      <div className="text-[#F1F1F5]">{formatPrice(q.price, q.symbol)}</div>
                      <div className={q.changePct >= 0 ? 'text-[#6EE7A0] text-[10px]' : 'text-[#EC5366] text-[10px]'}>
                        {q.changePct >= 0 ? '+' : ''}
                        {q.changePct.toFixed(2)}%
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Live Price & % Change */}
          {activeQuote && (
            <div className="flex items-center gap-2.5 font-mono tabular-nums">
              <span className="text-base font-semibold text-[#F1F1F5]">
                {formatPrice(activeQuote.price, symbol)}
              </span>
              <span
                className={`text-xs font-medium ${
                  activeQuote.changePct >= 0 ? 'text-[#6EE7A0]' : 'text-[#EC5366]'
                }`}
              >
                {activeQuote.changePct >= 0 ? '+' : ''}
                {activeQuote.changePct.toFixed(2)}%
              </span>
              <div className="hidden sm:flex items-center gap-2 text-[11px] text-[#9294A3] border-l border-[#272833] pl-2.5">
                <span>
                  Bid <strong className="text-[#EC5366] font-medium">{formatPrice(activeQuote.bid, symbol)}</strong>
                </span>
                <span>
                  Ask <strong className="text-[#6EE7A0] font-medium">{formatPrice(activeQuote.ask, symbol)}</strong>
                </span>
              </div>
            </div>
          )}

          {/* Source Indicator */}
          <span className="text-[11px] text-[#9294A3] hidden xl:inline">
            {isDemo ? 'Demo Feed' : sourceLabel}
          </span>
        </div>

        {/* Timeframe Selector */}
        <div className="flex items-center gap-1 bg-[#0D0E16] p-0.5 rounded-md border border-[#272833]">
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => onSelectTimeframe(tf)}
              className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors ${
                tf === timeframe
                  ? 'bg-[#272833] text-[#F1F1F5] font-semibold'
                  : 'text-[#9294A3] hover:text-[#F1F1F5]'
              }`}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>

      {/* Chart Toolbar: Indicators, Drawing Tools, Overlays, Zoom, Fullscreen */}
      <div className="px-3 py-1.5 bg-[#14151E]/60 border-b border-[#272833] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Indicators Dropdown */}
          <div ref={indMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setIndMenuOpen((v) => !v)}
              className="h-6 px-2 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded flex items-center gap-1 text-[#F1F1F5]"
            >
              <SlidersHorizontal className="w-3 h-3 text-[#9294A3]" />
              <span>Indicators</span>
            </button>
            {indMenuOpen && (
              <div className="absolute left-0 mt-1 w-48 bg-[#171822] border border-[#272833] rounded-lg shadow-xl p-1.5 z-40 space-y-0.5">
                {(
                  [
                    ['ema20', 'EMA (20)', '#60A5FA'],
                    ['ema50', 'EMA (50)', '#F59E0B'],
                    ['sma200', 'SMA (200)', '#E879F9'],
                    ['bollinger', 'Bollinger (20, 2)', '#9294A3'],
                    ['rsi', 'RSI (14) Pane', '#A78BFA'],
                    ['volume', 'Volume Histogram', '#6EE7A0'],
                  ] as const
                ).map(([key, label, dotColor]) => (
                  <label
                    key={key}
                    className="flex items-center justify-between px-2 py-1.5 rounded hover:bg-[#1E202C] cursor-pointer text-xs text-[#F1F1F5]"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: dotColor }} />
                      {label}
                    </span>
                    <input
                      type="checkbox"
                      checked={indicators[key]}
                      onChange={() =>
                        setIndicators((prev) => ({
                          ...prev,
                          [key]: !prev[key],
                        }))
                      }
                      className="accent-[#A78BFA]"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="h-3.5 w-px bg-[#272833]" />

          {/* Drawing Tools */}
          <button
            type="button"
            onClick={() => {
              setDrawingTool('crosshair');
              setPendingTrendPoint(null);
            }}
            title="Crosshair Cursor"
            className={`h-6 px-2 rounded border flex items-center gap-1 ${
              drawingTool === 'crosshair'
                ? 'bg-[#272833] border-[#3A3C4E] text-[#F1F1F5]'
                : 'bg-[#171822] border-[#272833] text-[#9294A3] hover:text-[#F1F1F5]'
            }`}
          >
            <Crosshair className="w-3 h-3" />
            <span className="hidden sm:inline">Crosshair</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawingTool('hline');
              setPendingTrendPoint(null);
            }}
            title="Click chart to place horizontal level"
            className={`h-6 px-2 rounded border flex items-center gap-1 ${
              drawingTool === 'hline'
                ? 'bg-[#F59E0B]/20 border-[#F59E0B] text-[#F59E0B]'
                : 'bg-[#171822] border-[#272833] text-[#9294A3] hover:text-[#F1F1F5]'
            }`}
          >
            <Minus className="w-3 h-3" />
            <span className="hidden sm:inline">H-Line</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setDrawingTool('trend');
              setPendingTrendPoint(null);
            }}
            title="Click two points on chart to draw trendline"
            className={`h-6 px-2 rounded border flex items-center gap-1 ${
              drawingTool === 'trend'
                ? 'bg-[#38BDF8]/20 border-[#38BDF8] text-[#38BDF8]'
                : 'bg-[#171822] border-[#272833] text-[#9294A3] hover:text-[#F1F1F5]'
            }`}
          >
            <TrendingUp className="w-3 h-3" />
            <span className="hidden sm:inline">
              {pendingTrendPoint ? 'Select Point 2' : 'Trend'}
            </span>
          </button>
          {drawings.length > 0 && (
            <button
              type="button"
              onClick={() => setDrawings([])}
              title="Clear user drawings"
              className="h-6 px-1.5 rounded border border-[#272833] bg-[#171822] text-[#9294A3] hover:text-[#EC5366]"
            >
              <Eraser className="w-3 h-3" />
            </button>
          )}

          <div className="h-3.5 w-px bg-[#272833]" />

          {/* Overlays: S/R, Trade Markers, AI Levels */}
          <button
            type="button"
            onClick={() => setShowSR((v) => !v)}
            className={`h-6 px-2 rounded border flex items-center gap-1 ${
              showSR
                ? 'bg-[#272833] border-[#3A3C4E] text-[#F1F1F5]'
                : 'bg-[#171822] border-[#272833] text-[#9294A3]'
            }`}
          >
            <Layers className="w-3 h-3" />
            <span>S/R</span>
          </button>
          <button
            type="button"
            onClick={() => setShowTradeMarkers((v) => !v)}
            className={`h-6 px-2 rounded border flex items-center gap-1 ${
              showTradeMarkers
                ? 'bg-[#272833] border-[#3A3C4E] text-[#6EE7A0]'
                : 'bg-[#171822] border-[#272833] text-[#9294A3]'
            }`}
          >
            <Activity className="w-3 h-3" />
            <span>Trades</span>
          </button>
          <button
            type="button"
            onClick={onToggleAiOverlay}
            disabled={!aiAnalysis || aiAnalysis.symbol !== symbol}
            title={
              aiAnalysis && aiAnalysis.symbol === symbol
                ? 'Toggle AI-generated support/resistance overlay (distinct from verified market price)'
                : 'Run AI Chart Analysis to enable AI chart level overlay'
            }
            className={`h-6 px-2 rounded border flex items-center gap-1 transition-colors ${
              showAiOverlay && aiAnalysis?.symbol === symbol
                ? 'bg-[#A78BFA]/20 border-[#A78BFA] text-[#A78BFA]'
                : 'bg-[#171822] border-[#272833] text-[#9294A3] disabled:opacity-40'
            }`}
          >
            <Bot className="w-3 h-3" />
            <span>AI Levels</span>
          </button>
        </div>

        {/* Zoom & Fullscreen */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => handleZoom(0.7)}
            aria-label="Zoom in"
            className="h-6 w-6 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded flex items-center justify-center text-[#9294A3] hover:text-[#F1F1F5]"
          >
            <ZoomIn className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => handleZoom(1.35)}
            aria-label="Zoom out"
            className="h-6 w-6 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded flex items-center justify-center text-[#9294A3] hover:text-[#F1F1F5]"
          >
            <ZoomOut className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => chartRef.current?.timeScale().fitContent()}
            aria-label="Reset chart zoom"
            title="Fit content"
            className="h-6 w-6 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded flex items-center justify-center text-[#9294A3] hover:text-[#F1F1F5]"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen chart'}
            className="h-6 px-2 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded flex items-center gap-1 text-[#9294A3] hover:text-[#F1F1F5]"
          >
            {isFullscreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
          </button>
        </div>
      </div>

      {/* Chart Canvas Area */}
      <div
        className="relative w-full bg-[#171822]"
        style={{ height: isFullscreen ? 'calc(100vh - 115px)' : `${heightPx}px` }}
      >
        {/* OHLC Readout */}
        {latestBar && (
          <div className="absolute top-2 left-3 z-10 pointer-events-none flex flex-wrap items-center gap-3 text-[11px] font-mono tabular-nums bg-[#171822]/85 px-2 py-0.5 rounded border border-[#272833]/70">
            <span className="text-[#9294A3]">
              O <span className="text-[#F1F1F5]">{formatPrice(latestBar.open, symbol)}</span>
            </span>
            <span className="text-[#9294A3]">
              H <span className="text-[#6EE7A0]">{formatPrice(latestBar.high, symbol)}</span>
            </span>
            <span className="text-[#9294A3]">
              L <span className="text-[#EC5366]">{formatPrice(latestBar.low, symbol)}</span>
            </span>
            <span className="text-[#9294A3]">
              C <span className="text-[#F1F1F5]">{formatPrice(latestBar.close, symbol)}</span>
            </span>
            {showAiOverlay && aiAnalysis?.symbol === symbol && (
              <span className="text-[#A78BFA]">AI Overlay Active (Non-Verified)</span>
            )}
          </div>
        )}

        {drawingTool !== 'crosshair' && (
          <div className="absolute top-2 right-16 z-10 pointer-events-none px-2 py-0.5 rounded bg-[#14151E] border border-[#A78BFA]/50 text-[11px] text-[#A78BFA]">
            {drawingTool === 'hline'
              ? 'Click chart to place horizontal level'
              : pendingTrendPoint
                ? 'Click second point to finish trendline'
                : 'Click first point for trendline'}
          </div>
        )}

        {loading && (
          <div className="absolute inset-0 z-20 bg-[#171822]/70 flex items-center justify-center text-xs text-[#9294A3]">
            Loading {symbol} {timeframe} candles...
          </div>
        )}

        <div ref={containerRef} className="w-full h-full" />
      </div>
    </section>
  );
};
