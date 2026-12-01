import React, { useMemo, useState } from 'react';
import {
  Download,
  FileSpreadsheet,
  FileText,
  History,
  Loader2,
  X,
} from 'lucide-react';
import type {
  AIAnalysisResult,
  ReportConfig,
  ReportFormat,
  ReportHistoryItem,
  SymbolCode,
  TradeRecord,
} from '../types/trading';
import {
  buildEquityCurve,
  computePerformanceMetrics,
  formatCurrency,
  formatPrice,
  formatTimestampCompact,
} from '../utils/tradingMath';
import { exportTradingReport } from '../utils/reportExporter';

interface ReportCenterViewProps {
  trades: TradeRecord[];
  aiAnalysis: AIAnalysisResult | null;
  history: ReportHistoryItem[];
  onAddHistory: (item: ReportHistoryItem) => void;
  isModal?: boolean;
  onCloseModal?: () => void;
}

const FORMATS: ReportFormat[] = ['PDF', 'DOCX', 'XLSX', 'CSV'];

export const ReportCenterView: React.FC<ReportCenterViewProps> = ({
  trades,
  aiAnalysis,
  history,
  onAddHistory,
  isModal = false,
  onCloseModal,
}) => {
  const defaultStart = useMemo(() => {
    const d = new Date(Date.now() - 35 * 86400 * 1000);
    return d.toISOString().slice(0, 10);
  }, []);
  const defaultEnd = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const [config, setConfig] = useState<ReportConfig>({
    startDate: defaultStart,
    endDate: defaultEnd,
    account: 'ALL',
    symbolFilter: 'ALL',
    includeCharts: true,
    includeAiConclusion: true,
    format: 'PDF',
  });
  const [exporting, setExporting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const accounts = useMemo(() => {
    const set = new Set(trades.map((t) => t.account));
    return ['ALL', ...Array.from(set)];
  }, [trades]);

  const filteredTrades = useMemo(() => {
    const startMs = new Date(`${config.startDate}T00:00:00Z`).getTime();
    const endMs = new Date(`${config.endDate}T23:59:59Z`).getTime();
    return trades.filter((t) => {
      if (config.account !== 'ALL' && t.account !== config.account) return false;
      if (config.symbolFilter !== 'ALL' && t.symbol !== config.symbolFilter) return false;
      const ts = new Date(t.openTime).getTime();
      if (Number.isFinite(startMs) && ts < startMs) return false;
      if (Number.isFinite(endMs) && ts > endMs) return false;
      return true;
    });
  }, [trades, config]);

  const metrics = useMemo(() => computePerformanceMetrics(filteredTrades), [filteredTrades]);
  const equityCurve = useMemo(() => buildEquityCurve(filteredTrades), [filteredTrades]);

  const handleGenerate = async () => {
    setExporting(true);
    setStatusMsg(null);
    try {
      const filename = await exportTradingReport({
        config,
        trades: filteredTrades,
        metrics,
        aiAnalysis,
      });
      onAddHistory({
        id: `rep-${Date.now()}`,
        title: filename,
        createdAt: new Date().toISOString(),
        format: config.format,
        startDate: config.startDate,
        endDate: config.endDate,
        account: config.account,
        symbolFilter: config.symbolFilter,
        tradeCount: filteredTrades.length,
        netProfit: metrics.netProfit,
        config: { ...config },
      });
      setStatusMsg(`Generated ${filename}`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Report generation failed.');
    } finally {
      setExporting(false);
    }
  };

  const handleReDownload = async (item: ReportHistoryItem) => {
    const subset = trades.filter((t) => {
      if (item.config.account !== 'ALL' && t.account !== item.config.account) return false;
      if (item.config.symbolFilter !== 'ALL' && t.symbol !== item.config.symbolFilter) return false;
      const ts = new Date(t.openTime).getTime();
      return (
        ts >= new Date(`${item.startDate}T00:00:00Z`).getTime() &&
        ts <= new Date(`${item.endDate}T23:59:59Z`).getTime()
      );
    });
    await exportTradingReport({
      config: item.config,
      trades: subset,
      metrics: computePerformanceMetrics(subset),
      aiAnalysis,
    });
  };

  const renderPreviewChart = () => {
    if (equityCurve.length < 2) return null;
    const vals = equityCurve.map((p) => p.equity);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const w = 520;
    const h = 110;
    const pts = equityCurve
      .map((p, i) => {
        const x = (i / (equityCurve.length - 1)) * (w - 20) + 10;
        const y = h - 12 - ((p.equity - min) / span) * (h - 24);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-28 bg-[#0D0E16] border border-[#272833] rounded-md">
        <polyline
          fill="none"
          stroke={metrics.netProfit >= 0 ? '#6EE7A0' : '#EC5366'}
          strokeWidth="2"
          points={pts}
        />
      </svg>
    );
  };

  const content = (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
      {/* Left Configuration & History (4 cols) */}
      <div className="lg:col-span-4 space-y-3">
        <div className="bg-[#171822] border border-[#272833] rounded-lg p-3.5 space-y-3">
          <div className="flex items-center justify-between border-b border-[#272833] pb-2">
            <div className="flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#A78BFA]" />
              <h3 className="text-xs font-semibold text-[#F1F1F5]">Report Configuration</h3>
            </div>
            {isModal && onCloseModal && (
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="Close report modal"
                className="text-[#9294A3] hover:text-[#F1F1F5]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-[#9294A3]">Start Date</span>
              <input
                type="date"
                value={config.startDate}
                onChange={(e) => setConfig((c) => ({ ...c, startDate: e.target.value }))}
                className="h-8 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] font-mono text-[11px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] text-[#9294A3]">End Date</span>
              <input
                type="date"
                value={config.endDate}
                onChange={(e) => setConfig((c) => ({ ...c, endDate: e.target.value }))}
                className="h-8 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] font-mono text-[11px]"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-xs">
            <span className="text-[11px] text-[#9294A3]">Trading Account</span>
            <select
              value={config.account}
              onChange={(e) => setConfig((c) => ({ ...c, account: e.target.value }))}
              className="h-8 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] text-xs"
            >
              {accounts.map((acc) => (
                <option key={acc} value={acc}>
                  {acc === 'ALL' ? 'All Connected / Demo Accounts' : acc}
                </option>
              ))}
            </select>
          </label>

          <label className="flex flex-col gap-1 text-xs">
            <span className="text-[11px] text-[#9294A3]">Instrument Filter</span>
            <select
              value={config.symbolFilter}
              onChange={(e) =>
                setConfig((c) => ({ ...c, symbolFilter: e.target.value as SymbolCode | 'ALL' }))
              }
              className="h-8 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] text-xs"
            >
              {['ALL', 'XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY', 'BTCUSD', 'ETHUSD', 'NASDAQ', 'DXY'].map(
                (sym) => (
                  <option key={sym} value={sym}>
                    {sym === 'ALL' ? 'All Instruments' : sym}
                  </option>
                )
              )}
            </select>
          </label>

          <div className="space-y-2 pt-1">
            <label className="flex items-center justify-between text-xs text-[#F1F1F5] cursor-pointer">
              <span>Include Equity Curve Chart</span>
              <input
                type="checkbox"
                checked={config.includeCharts}
                onChange={(e) => setConfig((c) => ({ ...c, includeCharts: e.target.checked }))}
                className="accent-[#A78BFA]"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-[#F1F1F5] cursor-pointer">
              <span>Include AI Market Conclusion</span>
              <input
                type="checkbox"
                checked={config.includeAiConclusion}
                onChange={(e) => setConfig((c) => ({ ...c, includeAiConclusion: e.target.checked }))}
                className="accent-[#A78BFA]"
              />
            </label>
          </div>

          <div>
            <span className="text-[11px] text-[#9294A3] block mb-1.5">Export Format</span>
            <div className="grid grid-cols-4 gap-1.5">
              {FORMATS.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, format: fmt }))}
                  className={`h-8 rounded border text-xs font-mono transition-colors ${
                    config.format === fmt
                      ? 'bg-[#A78BFA]/20 border-[#A78BFA] text-[#F1F1F5] font-semibold'
                      : 'bg-[#0D0E16] border-[#272833] text-[#9294A3] hover:text-[#F1F1F5]'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            disabled={exporting}
            onClick={handleGenerate}
            className="w-full h-9 bg-[#6EE7A0] hover:bg-[#5CD98F] text-[#0D0E16] font-semibold text-xs rounded-md flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            <span>Generate &amp; Download {config.format}</span>
          </button>

          {statusMsg && (
            <div className="text-[11px] text-[#6EE7A0] bg-[#6EE7A0]/10 border border-[#6EE7A0]/30 rounded px-2.5 py-1.5">
              {statusMsg}
            </div>
          )}
        </div>

        {/* Report History */}
        <div className="bg-[#171822] border border-[#272833] rounded-lg p-3.5">
          <div className="flex items-center gap-2 border-b border-[#272833] pb-2 mb-2">
            <History className="w-3.5 h-3.5 text-[#9294A3]" />
            <h3 className="text-xs font-semibold text-[#F1F1F5]">Report History</h3>
          </div>
          {history.length === 0 ? (
            <div className="text-xs text-[#9294A3] py-4 text-center">
              Generated reports will appear here for instant re-download.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="p-2 bg-[#14151E] border border-[#272833] rounded flex items-center justify-between gap-2 text-[11px]"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[#F1F1F5] truncate">{item.title}</div>
                    <div className="text-[10px] text-[#9294A3]">
                      {item.format} · {item.tradeCount} trades · {formatTimestampCompact(item.createdAt)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleReDownload(item)}
                    className="h-7 px-2 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded text-[#F1F1F5] shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right Live Report Preview (8 cols) */}
      <div className="lg:col-span-8 bg-[#171822] border border-[#272833] rounded-lg p-4 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-[#272833] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#6EE7A0]" />
              <h3 className="text-sm font-semibold text-[#F1F1F5]">
                Financial Statement Preview
              </h3>
            </div>
            <p className="text-[11px] text-[#9294A3] mt-0.5 font-mono">
              {config.startDate} to {config.endDate} · {config.account} · {config.symbolFilter}
            </p>
          </div>
          <span className="text-[11px] font-mono text-[#A78BFA]">{config.format} Layout</span>
        </div>

        {/* KPI Preview Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-2.5 bg-[#14151E] border border-[#272833] rounded">
            <span className="text-[10px] text-[#9294A3] block">Win Rate</span>
            <span className="text-base font-bold font-mono tabular-nums text-[#6EE7A0]">
              {metrics.winRate}%
            </span>
          </div>
          <div className="p-2.5 bg-[#14151E] border border-[#272833] rounded">
            <span className="text-[10px] text-[#9294A3] block">Net Profit</span>
            <span
              className={`text-base font-bold font-mono tabular-nums ${
                metrics.netProfit >= 0 ? 'text-[#6EE7A0]' : 'text-[#EC5366]'
              }`}
            >
              {formatCurrency(metrics.netProfit)}
            </span>
          </div>
          <div className="p-2.5 bg-[#14151E] border border-[#272833] rounded">
            <span className="text-[10px] text-[#9294A3] block">Profit Factor</span>
            <span className="text-base font-bold font-mono tabular-nums text-[#F1F1F5]">
              {metrics.profitFactor}
            </span>
          </div>
          <div className="p-2.5 bg-[#14151E] border border-[#272833] rounded">
            <span className="text-[10px] text-[#9294A3] block">Max Drawdown</span>
            <span className="text-base font-bold font-mono tabular-nums text-[#EC5366]">
              -{metrics.maxDrawdownPct}%
            </span>
          </div>
        </div>

        {config.includeCharts && (
          <div>
            <span className="text-[11px] text-[#9294A3] block mb-1.5">Equity Progression Preview</span>
            {renderPreviewChart()}
          </div>
        )}

        {config.includeAiConclusion && (
          <div className="p-3 bg-[#14151E] border border-[#A78BFA]/30 rounded-md">
            <span className="text-[11px] font-semibold text-[#A78BFA] block">
              AI Market Conclusion Inclusion
            </span>
            <p className="text-xs text-[#F1F1F5] mt-1 leading-relaxed">
              {aiAnalysis
                ? `${aiAnalysis.symbol} (${aiAnalysis.timeframe}) — ${aiAnalysis.conclusion}`
                : 'No AI conclusion generated yet. Run an AI Market Analyst query to embed commentary in your exported report.'}
            </p>
          </div>
        )}

        {/* Filtered Ledger Preview */}
        <div className="overflow-x-auto border border-[#272833] rounded-md">
          <table className="w-full text-left border-collapse text-[11px]">
            <thead>
              <tr className="bg-[#14151E] border-b border-[#272833] text-[#9294A3]">
                <th className="py-1.5 px-2.5">Ticket</th>
                <th className="py-1.5 px-2">Symbol</th>
                <th className="py-1.5 px-2">Side</th>
                <th className="py-1.5 px-2 text-right">Lots</th>
                <th className="py-1.5 px-2 text-right">Entry</th>
                <th className="py-1.5 px-2 text-right">Exit</th>
                <th className="py-1.5 px-2.5 text-right">Net P&amp;L</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#272833] font-mono tabular-nums">
              {filteredTrades.slice(0, 8).map((t) => (
                <tr key={t.id}>
                  <td className="py-1.5 px-2.5 text-[#9294A3]">{t.ticketId}</td>
                  <td className="py-1.5 px-2 text-[#F1F1F5] font-semibold">{t.symbol}</td>
                  <td className={`py-1.5 px-2 ${t.side === 'BUY' ? 'text-[#6EE7A0]' : 'text-[#EC5366]'}`}>
                    {t.side}
                  </td>
                  <td className="py-1.5 px-2 text-right text-[#F1F1F5]">{t.lotSize.toFixed(2)}</td>
                  <td className="py-1.5 px-2 text-right text-[#F1F1F5]">{formatPrice(t.entryPrice, t.symbol)}</td>
                  <td className="py-1.5 px-2 text-right text-[#F1F1F5]">
                    {t.exitPrice !== null ? formatPrice(t.exitPrice, t.symbol) : 'Open'}
                  </td>
                  <td
                    className={`py-1.5 px-2.5 text-right font-semibold ${
                      t.netPnl >= 0 ? 'text-[#6EE7A0]' : 'text-[#EC5366]'
                    }`}
                  >
                    {formatCurrency(t.netPnl)}
                  </td>
                </tr>
              ))}
              {filteredTrades.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center font-sans text-[#9294A3]">
                    No trades in selected date/instrument range.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  if (isModal) {
    return (
      <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
        <div className="w-full max-w-6xl bg-[#0D0E16] border border-[#272833] rounded-lg p-4 max-h-[92vh] overflow-y-auto shadow-2xl">
          {content}
        </div>
      </div>
    );
  }

  return content;
};
