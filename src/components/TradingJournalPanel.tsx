import React, { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  FileSpreadsheet,
  Plus,
  Search,
  X,
  Bot,
  CandlestickChart,
} from 'lucide-react';
import type { SymbolCode, TradeRecord } from '../types/trading';
import {
  formatCurrency,
  formatPrice,
  formatTimestampCompact,
} from '../utils/tradingMath';

interface TradingJournalPanelProps {
  trades: TradeRecord[];
  isDemo: boolean;
  onSelectSymbol: (sym: SymbolCode) => void;
  onEvaluateTradeWithAI: (trade: TradeRecord) => void;
  onUpdateTradeNotes: (tradeId: string, notes: string, setupTag: string) => Promise<void>;
  onAddTrade: (payload: Partial<TradeRecord>) => Promise<void>;
  onOpenReportModal: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  fullPage?: boolean;
}

type SortKey = 'openTime' | 'symbol' | 'netPnl' | 'lotSize';

const SYMBOLS: Array<SymbolCode | 'ALL'> = [
  'ALL',
  'XAUUSD',
  'EURUSD',
  'GBPUSD',
  'USDJPY',
  'BTCUSD',
  'ETHUSD',
  'NASDAQ',
  'DXY',
];

export const TradingJournalPanel: React.FC<TradingJournalPanelProps> = ({
  trades,
  isDemo,
  onSelectSymbol,
  onEvaluateTradeWithAI,
  onUpdateTradeNotes,
  onAddTrade,
  onOpenReportModal,
  collapsed,
  onToggleCollapse,
  fullPage = false,
}) => {
  const [search, setSearch] = useState('');
  const [symbolFilter, setSymbolFilter] = useState<SymbolCode | 'ALL'>('ALL');
  const [dateRange, setDateRange] = useState<'ALL' | '7D' | '30D' | '90D'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Closed' | 'Open'>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('openTime');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = fullPage ? 12 : 6;

  const [selectedTrade, setSelectedTrade] = useState<TradeRecord | null>(null);
  const [editNotes, setEditNotes] = useState('');
  const [editSetupTag, setEditSetupTag] = useState('');
  const [savingNotes, setSavingNotes] = useState(false);

  const [showAddForm, setShowAddForm] = useState(false);
  const [newSymbol, setNewSymbol] = useState<SymbolCode>('XAUUSD');
  const [newSide, setNewSide] = useState<'BUY' | 'SELL'>('BUY');
  const [newLots, setNewLots] = useState('0.25');
  const [newEntry, setNewEntry] = useState('2645.00');
  const [newExit, setNewExit] = useState('2658.00');
  const [newPnl, setNewPnl] = useState('325.00');
  const [newSetup, setNewSetup] = useState('Breakout Retest');

  const filteredTrades = useMemo(() => {
    const now = Date.now();
    const dayMs = 86400 * 1000;
    const cutoff =
      dateRange === '7D'
        ? now - 7 * dayMs
        : dateRange === '30D'
          ? now - 30 * dayMs
          : dateRange === '90D'
            ? now - 90 * dayMs
            : 0;

    const q = search.trim().toLowerCase();

    return trades
      .filter((t) => {
        if (symbolFilter !== 'ALL' && t.symbol !== symbolFilter) return false;
        if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
        if (cutoff > 0 && new Date(t.openTime).getTime() < cutoff) return false;
        if (q) {
          const hay = `${t.ticketId} ${t.symbol} ${t.side} ${t.setupTag} ${t.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        let cmp = 0;
        if (sortKey === 'openTime') {
          cmp = new Date(a.openTime).getTime() - new Date(b.openTime).getTime();
        } else if (sortKey === 'symbol') {
          cmp = a.symbol.localeCompare(b.symbol);
        } else if (sortKey === 'netPnl') {
          cmp = a.netPnl - b.netPnl;
        } else if (sortKey === 'lotSize') {
          cmp = a.lotSize - b.lotSize;
        }
        return sortAsc ? cmp : -cmp;
      });
  }, [trades, symbolFilter, statusFilter, dateRange, search, sortKey, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredTrades.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedTrades = filteredTrades.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortAsc((v) => !v);
    else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const handleOpenTrade = (trade: TradeRecord) => {
    setSelectedTrade(trade);
    setEditNotes(trade.notes);
    setEditSetupTag(trade.setupTag);
  };

  const handleSaveNotes = async () => {
    if (!selectedTrade) return;
    setSavingNotes(true);
    try {
      await onUpdateTradeNotes(selectedTrade.id, editNotes, editSetupTag);
      setSelectedTrade({ ...selectedTrade, notes: editNotes, setupTag: editSetupTag });
    } finally {
      setSavingNotes(false);
    }
  };

  const handleQuickCsvExport = () => {
    const headers = ['Ticket ID', 'Symbol', 'Side', 'Lot Size', 'Entry', 'Exit', 'SL', 'TP', 'Open Time', 'Close Time', 'Net P&L', 'Status'];
    const rows = filteredTrades.map((t) => [
      t.ticketId,
      t.symbol,
      t.side,
      t.lotSize.toFixed(2),
      formatPrice(t.entryPrice, t.symbol),
      t.exitPrice !== null ? formatPrice(t.exitPrice, t.symbol) : 'Open',
      formatPrice(t.stopLoss, t.symbol),
      formatPrice(t.takeProfit, t.symbol),
      t.openTime,
      t.closeTime ?? 'Open',
      t.netPnl.toFixed(2),
      t.status,
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TradeSpace_Journal_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCreateDemoTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    await onAddTrade({
      symbol: newSymbol,
      side: newSide,
      lotSize: Number(newLots) || 0.1,
      entryPrice: Number(newEntry) || 0,
      exitPrice: newExit ? Number(newExit) : null,
      netPnl: Number(newPnl) || 0,
      setupTag: newSetup,
      notes: 'Logged manually in Read-Only Journal Workspace.',
    });
    setShowAddForm(false);
  };

  return (
    <section className="bg-[#171822] border border-[#272833] rounded-lg flex flex-col overflow-hidden relative">
      {/* Header & Controls */}
      <div className="px-3 py-2 bg-[#14151E] border-b border-[#272833] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-xs font-semibold text-[#F1F1F5] whitespace-nowrap">Trading Journal</h2>
          {!fullPage && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand trading journal' : 'Collapse trading journal'}
              className="text-[#9294A3] hover:text-[#F1F1F5] p-0.5 rounded"
            >
              {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          )}
          <span className="text-[11px] text-[#9294A3] hidden sm:inline">
            {filteredTrades.length} entries · {isDemo ? 'Demo Data' : 'MT5 Synced'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Search */}
          <div className="relative">
            <Search className="w-3 h-3 text-[#9294A3] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Ticket, setup..."
              className="h-7 w-32 sm:w-40 pl-6 pr-2 bg-[#0D0E16] border border-[#272833] focus:border-[#A78BFA] rounded text-[11px] text-[#F1F1F5] placeholder-[#9294A3] focus:outline-none"
            />
          </div>

          {/* Symbol Filter */}
          <select
            value={symbolFilter}
            onChange={(e) => {
              setSymbolFilter(e.target.value as SymbolCode | 'ALL');
              setPage(1);
            }}
            aria-label="Filter journal by symbol"
            className="h-7 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[11px] text-[#F1F1F5] focus:outline-none"
          >
            {SYMBOLS.map((s) => (
              <option key={s} value={s}>
                {s === 'ALL' ? 'All Symbols' : s}
              </option>
            ))}
          </select>

          {/* Date Range Filter */}
          <select
            value={dateRange}
            onChange={(e) => {
              setDateRange(e.target.value as 'ALL' | '7D' | '30D' | '90D');
              setPage(1);
            }}
            aria-label="Filter journal by date range"
            className="h-7 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[11px] text-[#F1F1F5] focus:outline-none"
          >
            <option value="ALL">All Dates</option>
            <option value="7D">Last 7D</option>
            <option value="30D">Last 30D</option>
            <option value="90D">Last 90D</option>
          </select>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'ALL' | 'Closed' | 'Open');
              setPage(1);
            }}
            aria-label="Filter journal by status"
            className="h-7 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[11px] text-[#F1F1F5] focus:outline-none hidden sm:block"
          >
            <option value="ALL">All Status</option>
            <option value="Closed">Closed</option>
            <option value="Open">Open</option>
          </select>

          {/* Add Entry */}
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="h-7 px-2 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded text-[11px] text-[#F1F1F5] flex items-center gap-1"
          >
            <Plus className="w-3 h-3" />
            <span className="hidden xl:inline">Log Entry</span>
          </button>

          {/* Quick CSV */}
          <button
            type="button"
            onClick={handleQuickCsvExport}
            title="Export filtered rows to CSV"
            className="h-7 px-2 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded text-[11px] text-[#9294A3] hover:text-[#F1F1F5] flex items-center gap-1"
          >
            <Download className="w-3 h-3" />
            <span className="hidden lg:inline">CSV</span>
          </button>

          {/* Generate Report */}
          <button
            type="button"
            onClick={onOpenReportModal}
            className="h-7 px-2.5 bg-[#A78BFA]/20 hover:bg-[#A78BFA]/30 border border-[#A78BFA]/45 rounded text-[11px] font-medium text-[#F1F1F5] flex items-center gap-1.5 whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span>Generate Report</span>
          </button>
        </div>
      </div>

      {/* Inline Manual Journal Entry Form */}
      {showAddForm && !collapsed && (
        <form
          onSubmit={handleCreateDemoTrade}
          className="px-3 py-2.5 bg-[#14151E] border-b border-[#272833] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2 items-end text-[11px]"
        >
          <label className="flex flex-col gap-1">
            <span className="text-[#9294A3]">Symbol</span>
            <select
              value={newSymbol}
              onChange={(e) => setNewSymbol(e.target.value as SymbolCode)}
              className="h-7 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5]"
            >
              {SYMBOLS.filter((s) => s !== 'ALL').map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[#9294A3]">Side</span>
            <select
              value={newSide}
              onChange={(e) => setNewSide(e.target.value as 'BUY' | 'SELL')}
              className="h-7 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5]"
            >
              <option value="BUY">BUY</option>
              <option value="SELL">SELL</option>
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[#9294A3]">Lots</span>
            <input
              type="number"
              step="0.01"
              value={newLots}
              onChange={(e) => setNewLots(e.target.value)}
              className="h-7 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] font-mono"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[#9294A3]">Entry</span>
            <input
              type="number"
              step="any"
              value={newEntry}
              onChange={(e) => setNewEntry(e.target.value)}
              className="h-7 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] font-mono"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[#9294A3]">Exit</span>
            <input
              type="number"
              step="any"
              value={newExit}
              onChange={(e) => setNewExit(e.target.value)}
              className="h-7 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] font-mono"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[#9294A3]">Net P&amp;L ($)</span>
            <input
              type="number"
              step="0.01"
              value={newPnl}
              onChange={(e) => setNewPnl(e.target.value)}
              className="h-7 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5] font-mono"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[#9294A3]">Setup</span>
            <input
              type="text"
              value={newSetup}
              onChange={(e) => setNewSetup(e.target.value)}
              className="h-7 px-2 bg-[#0D0E16] border border-[#272833] rounded text-[#F1F1F5]"
            />
          </label>
          <div className="flex items-center gap-1.5">
            <button
              type="submit"
              className="h-7 px-3 bg-[#6EE7A0] text-[#0D0E16] font-semibold rounded"
            >
              Save
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="h-7 px-2 bg-[#171822] border border-[#272833] text-[#9294A3] rounded"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Table */}
      {!collapsed && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr className="bg-[#14151E]/80 border-b border-[#272833] text-[#9294A3]">
                  <th className="py-2 px-2.5 font-medium whitespace-nowrap">Ticket ID</th>
                  <th className="py-2 px-2 font-medium whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('symbol')}
                      className="flex items-center gap-1 hover:text-[#F1F1F5]"
                    >
                      Symbol <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2 px-2 font-medium whitespace-nowrap">Side</th>
                  <th className="py-2 px-2 font-medium text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('lotSize')}
                      className="inline-flex items-center gap-1 hover:text-[#F1F1F5]"
                    >
                      Lots <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2 px-2 font-medium text-right whitespace-nowrap">Entry</th>
                  <th className="py-2 px-2 font-medium text-right whitespace-nowrap">Exit</th>
                  <th className="py-2 px-2 font-medium text-right whitespace-nowrap hidden xl:table-cell">SL</th>
                  <th className="py-2 px-2 font-medium text-right whitespace-nowrap hidden xl:table-cell">TP</th>
                  <th className="py-2 px-2 font-medium whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('openTime')}
                      className="flex items-center gap-1 hover:text-[#F1F1F5]"
                    >
                      Open Time <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2 px-2 font-medium whitespace-nowrap hidden lg:table-cell">Close Time</th>
                  <th className="py-2 px-2 font-medium text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => handleSort('netPnl')}
                      className="inline-flex items-center gap-1 hover:text-[#F1F1F5]"
                    >
                      Net P&amp;L <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-2 px-2.5 font-medium text-right whitespace-nowrap">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#272833] font-mono tabular-nums">
                {pagedTrades.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="py-8 text-center font-sans text-xs text-[#9294A3]">
                      No journal transactions match the current filters.
                    </td>
                  </tr>
                ) : (
                  pagedTrades.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => handleOpenTrade(t)}
                      className="hover:bg-[#1D1F2C] cursor-pointer transition-colors"
                    >
                      <td className="py-2 px-2.5 text-[#9294A3] whitespace-nowrap">{t.ticketId}</td>
                      <td className="py-2 px-2 font-semibold text-[#F1F1F5] whitespace-nowrap">{t.symbol}</td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <span
                          className={`font-semibold ${
                            t.side === 'BUY' ? 'text-[#6EE7A0]' : 'text-[#EC5366]'
                          }`}
                        >
                          {t.side}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-right text-[#F1F1F5] whitespace-nowrap">
                        {t.lotSize.toFixed(2)}
                      </td>
                      <td className="py-2 px-2 text-right text-[#F1F1F5] whitespace-nowrap">
                        {formatPrice(t.entryPrice, t.symbol)}
                      </td>
                      <td className="py-2 px-2 text-right text-[#F1F1F5] whitespace-nowrap">
                        {t.exitPrice !== null ? formatPrice(t.exitPrice, t.symbol) : '—'}
                      </td>
                      <td className="py-2 px-2 text-right text-[#9294A3] whitespace-nowrap hidden xl:table-cell">
                        {formatPrice(t.stopLoss, t.symbol)}
                      </td>
                      <td className="py-2 px-2 text-right text-[#9294A3] whitespace-nowrap hidden xl:table-cell">
                        {formatPrice(t.takeProfit, t.symbol)}
                      </td>
                      <td className="py-2 px-2 text-[#9294A3] font-sans whitespace-nowrap">
                        {formatTimestampCompact(t.openTime)}
                      </td>
                      <td className="py-2 px-2 text-[#9294A3] font-sans whitespace-nowrap hidden lg:table-cell">
                        {formatTimestampCompact(t.closeTime)}
                      </td>
                      <td
                        className={`py-2 px-2 text-right font-semibold whitespace-nowrap ${
                          t.netPnl >= 0 ? 'text-[#6EE7A0]' : 'text-[#EC5366]'
                        }`}
                      >
                        {formatCurrency(t.netPnl)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-sans whitespace-nowrap">
                        <span
                          className={
                            t.status === 'Open'
                              ? 'text-[#A78BFA] font-medium'
                              : 'text-[#9294A3]'
                          }
                        >
                          {t.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="px-3 py-1.5 bg-[#14151E] border-t border-[#272833] flex items-center justify-between text-[11px] text-[#9294A3]">
            <span>
              Showing {pagedTrades.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–
              {(currentPage - 1) * pageSize + pagedTrades.length} of {filteredTrades.length}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Previous page"
                className="h-6 w-6 rounded border border-[#272833] bg-[#171822] flex items-center justify-center disabled:opacity-40 hover:text-[#F1F1F5]"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 font-mono tabular-nums text-[#F1F1F5]">
                {currentPage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                aria-label="Next page"
                className="h-6 w-6 rounded border border-[#272833] bg-[#171822] flex items-center justify-center disabled:opacity-40 hover:text-[#F1F1F5]"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </>
      )}

      {/* Detailed Trade Analysis Drawer */}
      {selectedTrade && (
        <div className="fixed inset-0 z-50 bg-black/55 flex justify-end">
          <div className="w-full max-w-md bg-[#14151E] border-l border-[#272833] h-full flex flex-col shadow-2xl">
            <div className="px-4 py-3 border-b border-[#272833] flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-mono font-bold text-[#F1F1F5]">
                    {selectedTrade.symbol}
                  </span>
                  <span
                    className={`text-xs font-mono font-semibold ${
                      selectedTrade.side === 'BUY' ? 'text-[#6EE7A0]' : 'text-[#EC5366]'
                    }`}
                  >
                    {selectedTrade.side} {selectedTrade.lotSize.toFixed(2)} Lots
                  </span>
                </div>
                <div className="text-[11px] font-mono text-[#9294A3]">
                  {selectedTrade.ticketId} · {selectedTrade.account}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTrade(null)}
                aria-label="Close trade detail panel"
                className="p-1 text-[#9294A3] hover:text-[#F1F1F5]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex-1 overflow-y-auto space-y-4 text-xs">
              {/* P&L Banner */}
              <div className="p-3 bg-[#171822] border border-[#272833] rounded-lg flex items-center justify-between">
                <div>
                  <span className="text-[11px] text-[#9294A3] block">Net Profit / Loss</span>
                  <span
                    className={`text-2xl font-bold font-mono tabular-nums ${
                      selectedTrade.netPnl >= 0 ? 'text-[#6EE7A0]' : 'text-[#EC5366]'
                    }`}
                  >
                    {formatCurrency(selectedTrade.netPnl)}
                  </span>
                </div>
                <div className="text-right font-mono tabular-nums">
                  <span className="text-[11px] font-sans text-[#9294A3] block">Realized R</span>
                  <span className="text-base font-semibold text-[#F1F1F5]">
                    {selectedTrade.rMultiple >= 0 ? '+' : ''}
                    {selectedTrade.rMultiple.toFixed(2)}R
                  </span>
                </div>
              </div>

              {/* Execution Grid */}
              <div className="bg-[#171822] border border-[#272833] rounded-lg divide-y divide-[#272833] font-mono tabular-nums">
                <div className="px-3 py-2 flex justify-between">
                  <span className="font-sans text-[#9294A3]">Entry Price</span>
                  <span className="text-[#F1F1F5]">{formatPrice(selectedTrade.entryPrice, selectedTrade.symbol)}</span>
                </div>
                <div className="px-3 py-2 flex justify-between">
                  <span className="font-sans text-[#9294A3]">Exit Price</span>
                  <span className="text-[#F1F1F5]">
                    {selectedTrade.exitPrice !== null
                      ? formatPrice(selectedTrade.exitPrice, selectedTrade.symbol)
                      : 'Position Open'}
                  </span>
                </div>
                <div className="px-3 py-2 flex justify-between">
                  <span className="font-sans text-[#9294A3]">Stop Loss / Take Profit</span>
                  <span className="text-[#F1F1F5]">
                    {formatPrice(selectedTrade.stopLoss, selectedTrade.symbol)} /{' '}
                    {formatPrice(selectedTrade.takeProfit, selectedTrade.symbol)}
                  </span>
                </div>
                <div className="px-3 py-2 flex justify-between">
                  <span className="font-sans text-[#9294A3]">Commission / Swap</span>
                  <span className="text-[#9294A3]">
                    {formatCurrency(selectedTrade.commission)} / {formatCurrency(selectedTrade.swap)}
                  </span>
                </div>
                <div className="px-3 py-2 flex justify-between">
                  <span className="font-sans text-[#9294A3]">Open Time</span>
                  <span className="font-sans text-[#F1F1F5]">{formatTimestampCompact(selectedTrade.openTime)}</span>
                </div>
                <div className="px-3 py-2 flex justify-between">
                  <span className="font-sans text-[#9294A3]">Close Time</span>
                  <span className="font-sans text-[#F1F1F5]">{formatTimestampCompact(selectedTrade.closeTime)}</span>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSelectSymbol(selectedTrade.symbol);
                    setSelectedTrade(null);
                  }}
                  className="h-8 px-3 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded-md flex items-center justify-center gap-1.5 text-xs text-[#F1F1F5]"
                >
                  <CandlestickChart className="w-3.5 h-3.5 text-[#6EE7A0]" />
                  <span>Inspect on Chart</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onEvaluateTradeWithAI(selectedTrade);
                    setSelectedTrade(null);
                  }}
                  className="h-8 px-3 bg-[#A78BFA]/20 hover:bg-[#A78BFA]/30 border border-[#A78BFA]/40 rounded-md flex items-center justify-center gap-1.5 text-xs text-[#F1F1F5]"
                >
                  <Bot className="w-3.5 h-3.5 text-[#A78BFA]" />
                  <span>Evaluate with AI</span>
                </button>
              </div>

              {/* Editable Setup & Notes */}
              <div className="space-y-2.5 pt-2 border-t border-[#272833]">
                <label className="block">
                  <span className="text-[11px] text-[#9294A3] block mb-1">Setup Tag</span>
                  <input
                    type="text"
                    value={editSetupTag}
                    onChange={(e) => setEditSetupTag(e.target.value)}
                    className="w-full h-8 px-2.5 bg-[#0D0E16] border border-[#272833] focus:border-[#A78BFA] rounded-md text-xs text-[#F1F1F5] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-[#9294A3] block mb-1">Execution Notes</span>
                  <textarea
                    rows={4}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                    className="w-full p-2.5 bg-[#0D0E16] border border-[#272833] focus:border-[#A78BFA] rounded-md text-xs text-[#F1F1F5] focus:outline-none resize-none"
                  />
                </label>
                <button
                  type="button"
                  disabled={savingNotes}
                  onClick={handleSaveNotes}
                  className="w-full h-8 bg-[#6EE7A0] text-[#0D0E16] font-semibold rounded-md text-xs disabled:opacity-50"
                >
                  {savingNotes ? 'Saving...' : 'Save Journal Notes'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
