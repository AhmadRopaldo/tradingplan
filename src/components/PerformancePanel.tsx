import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { PerformanceMetrics, PerformancePeriod } from '../types/trading';
import { formatCurrency } from '../utils/tradingMath';

interface PerformancePanelProps {
  metrics: PerformanceMetrics;
  period: PerformancePeriod;
  onSelectPeriod: (period: PerformancePeriod) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  heightPx?: number;
}

const PERIODS: PerformancePeriod[] = ['7D', '30D', '90D', 'YTD', 'ALL'];

export const PerformancePanel: React.FC<PerformancePanelProps> = ({
  metrics,
  period,
  onSelectPeriod,
  collapsed,
  onToggleCollapse,
  heightPx = 468,
}) => {
  return (
    <section
      className="bg-[#171822] border border-[#272833] rounded-lg flex flex-col overflow-hidden"
      style={!collapsed ? { minHeight: `${heightPx}px` } : undefined}
    >
      {/* Header */}
      <div className="px-3 py-2 bg-[#14151E] border-b border-[#272833] flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h2 className="text-xs font-semibold text-[#F1F1F5] whitespace-nowrap">Performance</h2>
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand performance panel' : 'Collapse performance panel'}
            className="text-[#9294A3] hover:text-[#F1F1F5] p-0.5 rounded"
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Period Selector */}
        <div className="flex items-center bg-[#0D0E16] p-0.5 rounded border border-[#272833]">
          {PERIODS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => onSelectPeriod(p)}
              className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-colors ${
                p === period ? 'bg-[#272833] text-[#F1F1F5] font-semibold' : 'text-[#9294A3] hover:text-[#F1F1F5]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {!collapsed && (
        <div className="p-3 flex-1 flex flex-col justify-between gap-2.5">
          {/* Primary Metric: Large Win Rate % */}
          <div className="bg-[#14151E] border border-[#272833] rounded-md p-3">
            <div className="flex items-center justify-between text-[11px] text-[#9294A3]">
              <span>Win Rate</span>
              <span className="font-mono">{period}</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between gap-2">
              <span className="text-3xl font-bold font-mono tabular-nums tracking-tight text-[#6EE7A0]">
                {metrics.winRate.toFixed(1)}%
              </span>
              <span className="text-[11px] font-mono tabular-nums text-[#9294A3]">
                {metrics.totalTrades} trades
              </span>
            </div>
            {/* Compact Win/Loss Progress Bar */}
            <div className="mt-2.5 h-1.5 w-full bg-[#EC5366]/35 rounded-sm overflow-hidden flex">
              <div
                className="h-full bg-[#6EE7A0] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(0, metrics.winRate))}%` }}
              />
            </div>
          </div>

          {/* Compact Green & Red Performance Cards */}
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-[#6EE7A0]/10 border border-[#6EE7A0]/25 rounded-md p-2.5">
              <div className="text-[10px] text-[#6EE7A0] font-medium">Winning Trades</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#6EE7A0]">
                {metrics.winningTrades}
              </div>
              <div className="mt-0.5 text-[10px] font-mono tabular-nums text-[#9294A3]">
                Avg {formatCurrency(metrics.avgWin)}
              </div>
            </div>

            <div className="bg-[#EC5366]/10 border border-[#EC5366]/25 rounded-md p-2.5">
              <div className="text-[10px] text-[#EC5366] font-medium">Losing Trades</div>
              <div className="mt-1 text-lg font-bold font-mono tabular-nums text-[#EC5366]">
                {metrics.losingTrades}
              </div>
              <div className="mt-0.5 text-[10px] font-mono tabular-nums text-[#9294A3]">
                Avg -{formatCurrency(metrics.avgLoss, false)}
              </div>
            </div>
          </div>

          {/* Structured Key Metrics List */}
          <div className="bg-[#14151E] border border-[#272833] rounded-md divide-y divide-[#272833] text-xs">
            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <span className="text-[#9294A3]">Net Profit</span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  metrics.netProfit >= 0 ? 'text-[#6EE7A0]' : 'text-[#EC5366]'
                }`}
              >
                {formatCurrency(metrics.netProfit)}
              </span>
            </div>

            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <span className="text-[#9294A3]">Account Balance</span>
              <span className="font-mono font-semibold tabular-nums text-[#F1F1F5]">
                {formatCurrency(metrics.accountBalance, false)}
              </span>
            </div>

            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <span className="text-[#9294A3]">Profit Factor</span>
              <span className="font-mono font-semibold tabular-nums text-[#F1F1F5]">
                {metrics.profitFactor.toFixed(2)}
              </span>
            </div>

            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <span className="text-[#9294A3]">Max Drawdown</span>
              <span className="font-mono font-semibold tabular-nums text-[#EC5366]">
                -{metrics.maxDrawdownPct.toFixed(2)}%
              </span>
            </div>

            <div className="px-2.5 py-2 flex items-center justify-between gap-2">
              <span className="text-[#9294A3]">Total Trades</span>
              <span className="font-mono font-medium tabular-nums text-[#F1F1F5]">
                {metrics.totalTrades}
              </span>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
