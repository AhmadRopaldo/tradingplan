import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  ChevronDown,
  ChevronUp,
  Layers,
  Loader2,
  Maximize2,
  Send,
} from 'lucide-react';
import type {
  AIAnalysisResult,
  AIProviderId,
  SymbolCode,
  Timeframe,
} from '../types/trading';
import { formatPrice, formatTimestampCompact } from '../utils/tradingMath';

interface AIAnalystPanelProps {
  symbol: SymbolCode;
  timeframe: Timeframe;
  provider: AIProviderId;
  model: string;
  analysis: AIAnalysisResult | null;
  loading: boolean;
  error: string | null;
  onRunAnalysis: (mode: AIAnalysisResult['mode'], customQuestion?: string) => void;
  onOpenFullWorkspace: () => void;
  showAiOverlay: boolean;
  onToggleAiOverlay: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  fullPage?: boolean;
}

export const AIAnalystPanel: React.FC<AIAnalystPanelProps> = ({
  symbol,
  timeframe,
  provider,
  model,
  analysis,
  loading,
  error,
  onRunAnalysis,
  onOpenFullWorkspace,
  showAiOverlay,
  onToggleAiOverlay,
  collapsed,
  onToggleCollapse,
  fullPage = false,
}) => {
  const [question, setQuestion] = useState('');

  const handleSubmitQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || loading) return;
    onRunAnalysis('custom', question.trim());
    setQuestion('');
  };

  return (
    <section
      className={`bg-[#171822] border border-[#272833] rounded-lg flex flex-col overflow-hidden ${
        fullPage ? 'h-full min-h-[620px]' : ''
      }`}
    >
      {/* Header */}
      <div className="px-3 py-2 bg-[#14151E] border-b border-[#272833] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1.5 min-w-0">
          <Bot className="w-3.5 h-3.5 text-[#A78BFA] shrink-0" />
          <h2 className="text-xs font-semibold text-[#F1F1F5] truncate">AI Market Analyst</h2>
          {!fullPage && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={collapsed ? 'Expand AI Analyst' : 'Collapse AI Analyst'}
              className="text-[#9294A3] hover:text-[#F1F1F5] p-0.5 rounded"
            >
              {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-[10px] font-mono text-[#A78BFA] truncate max-w-[135px]">
            {provider.toUpperCase()} · {model}
          </span>
          {!fullPage && (
            <button
              type="button"
              onClick={onOpenFullWorkspace}
              title="Open Full AI Workspace"
              className="h-6 w-6 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded flex items-center justify-center text-[#9294A3] hover:text-[#F1F1F5]"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="p-3 flex-1 flex flex-col gap-2.5 overflow-y-auto">
          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-1.5 shrink-0">
            <button
              type="button"
              disabled={loading}
              onClick={() => onRunAnalysis('chart')}
              className="h-7 px-2 bg-[#A78BFA]/15 hover:bg-[#A78BFA]/25 border border-[#A78BFA]/40 rounded text-[11px] font-medium text-[#F1F1F5] transition-colors disabled:opacity-50 truncate"
            >
              Analyze Current Chart
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => onRunAnalysis('trend')}
              className="h-7 px-2 bg-[#14151E] hover:bg-[#1E202C] border border-[#272833] rounded text-[11px] font-medium text-[#F1F1F5] transition-colors disabled:opacity-50 truncate"
            >
              Analyze Market Trend
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => onRunAnalysis('trades')}
              className="h-7 px-2 bg-[#14151E] hover:bg-[#1E202C] border border-[#272833] rounded text-[11px] font-medium text-[#F1F1F5] transition-colors disabled:opacity-50 truncate"
            >
              Evaluate My Trades
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={() => onRunAnalysis('conclusion')}
              className="h-7 px-2 bg-[#14151E] hover:bg-[#1E202C] border border-[#272833] rounded text-[11px] font-medium text-[#F1F1F5] transition-colors disabled:opacity-50 truncate"
            >
              Generate AI Conclusion
            </button>
          </div>

          {/* Custom prompt input in Full Workspace or compact */}
          {fullPage && (
            <form onSubmit={handleSubmitQuestion} className="flex items-center gap-2 shrink-0">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={`Ask ${model} about ${symbol} (${timeframe}) structure, liquidity, or journal execution...`}
                className="flex-1 h-8 px-3 bg-[#0D0E16] border border-[#272833] focus:border-[#A78BFA] rounded-md text-xs text-[#F1F1F5] placeholder-[#9294A3] focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading || !question.trim()}
                className="h-8 px-3 bg-[#A78BFA] text-[#0D0E16] font-semibold text-xs rounded-md flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Ask</span>
              </button>
            </form>
          )}

          {/* Error Banner */}
          {error && (
            <div className="p-2.5 bg-[#EC5366]/10 border border-[#EC5366]/40 rounded-md text-[11px] text-[#EC5366] flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Loading State */}
          {loading && (
            <div className="flex-1 min-h-[180px] flex flex-col items-center justify-center gap-2 text-xs text-[#9294A3]">
              <Loader2 className="w-5 h-5 text-[#A78BFA] animate-spin" />
              <span>
                Analyzing {symbol} ({timeframe}) via {provider.toUpperCase()}...
              </span>
            </div>
          )}

          {/* Empty State */}
          {!loading && !analysis && !error && (
            <div className="flex-1 min-h-[180px] bg-[#14151E] border border-[#272833] rounded-md p-4 flex flex-col items-center justify-center text-center gap-2">
              <Bot className="w-6 h-6 text-[#A78BFA]" />
              <div className="text-xs font-medium text-[#F1F1F5]">
                Ready for {symbol} ({timeframe}) Research
              </div>
              <p className="text-[11px] text-[#9294A3] max-w-[260px]">
                Select an action above to evaluate live OHLC structure, support/resistance levels, and journal execution using {model}.
              </p>
            </div>
          )}

          {/* Structured Analysis Output */}
          {!loading && analysis && (
            <div className="space-y-2 text-[11px]">
              {/* Meta + Overlay Toggle */}
              <div className="flex items-center justify-between gap-2 text-[10px] text-[#9294A3]">
                <span className="font-mono">
                  {analysis.symbol} · {analysis.timeframe} · {formatTimestampCompact(analysis.timestamp)}
                </span>
                <button
                  type="button"
                  onClick={onToggleAiOverlay}
                  className={`px-1.5 py-0.5 rounded border flex items-center gap-1 transition-colors ${
                    showAiOverlay
                      ? 'bg-[#A78BFA]/20 border-[#A78BFA] text-[#A78BFA]'
                      : 'bg-[#14151E] border-[#272833] text-[#9294A3] hover:text-[#F1F1F5]'
                  }`}
                >
                  <Layers className="w-2.5 h-2.5" />
                  <span>{showAiOverlay ? 'Hide on Chart' : 'Plot on Chart'}</span>
                </button>
              </div>

              {/* Core Grid: Trend, Structure, Momentum, Volatility */}
              <div className="grid grid-cols-2 gap-1.5">
                <div className="bg-[#14151E] border border-[#272833] rounded p-2">
                  <div className="text-[10px] text-[#9294A3]">Market Trend</div>
                  <div className="text-[#F1F1F5] font-medium mt-0.5">{analysis.trend}</div>
                </div>
                <div className="bg-[#14151E] border border-[#272833] rounded p-2">
                  <div className="text-[10px] text-[#9294A3]">Structure</div>
                  <div className="text-[#F1F1F5] font-medium mt-0.5">{analysis.structure}</div>
                </div>
                <div className="bg-[#14151E] border border-[#272833] rounded p-2">
                  <div className="text-[10px] text-[#9294A3]">Momentum</div>
                  <div className="text-[#F1F1F5] mt-0.5">{analysis.momentum}</div>
                </div>
                <div className="bg-[#14151E] border border-[#272833] rounded p-2">
                  <div className="text-[10px] text-[#9294A3]">Volatility</div>
                  <div className="text-[#F1F1F5] mt-0.5">{analysis.volatility}</div>
                </div>
              </div>

              {/* Support & Resistance */}
              <div className="bg-[#14151E] border border-[#272833] rounded p-2 flex items-center justify-between gap-2 font-mono tabular-nums">
                <div>
                  <span className="text-[10px] font-sans text-[#9294A3] block">Support</span>
                  <span className="text-[#6EE7A0]">
                    {analysis.supportLevels.length > 0
                      ? analysis.supportLevels.map((l) => formatPrice(l, analysis.symbol)).join(' / ')
                      : '—'}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-sans text-[#9294A3] block">Resistance</span>
                  <span className="text-[#EC5366]">
                    {analysis.resistanceLevels.length > 0
                      ? analysis.resistanceLevels.map((l) => formatPrice(l, analysis.symbol)).join(' / ')
                      : '—'}
                  </span>
                </div>
              </div>

              {/* Scenarios */}
              <div className="grid grid-cols-1 gap-1.5">
                <div className="bg-[#6EE7A0]/5 border border-[#6EE7A0]/20 rounded p-2">
                  <span className="text-[10px] font-semibold text-[#6EE7A0] block">Bullish Scenario</span>
                  <p className="text-[#F1F1F5] mt-0.5 leading-relaxed">{analysis.bullishScenario}</p>
                </div>
                <div className="bg-[#EC5366]/5 border border-[#EC5366]/20 rounded p-2">
                  <span className="text-[10px] font-semibold text-[#EC5366] block">Bearish Scenario</span>
                  <p className="text-[#F1F1F5] mt-0.5 leading-relaxed">{analysis.bearishScenario}</p>
                </div>
              </div>

              {/* Risk Factors */}
              {analysis.riskFactors.length > 0 && (
                <div className="bg-[#14151E] border border-[#272833] rounded p-2">
                  <span className="text-[10px] text-[#9294A3] block">Risk Factors</span>
                  <ul className="mt-1 space-y-0.5 list-disc list-inside text-[#F1F1F5]">
                    {analysis.riskFactors.map((rf, i) => (
                      <li key={i}>{rf}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Conclusion */}
              <div className="bg-[#A78BFA]/10 border border-[#A78BFA]/30 rounded p-2.5">
                <span className="text-[10px] font-semibold text-[#A78BFA] block">AI Market Conclusion</span>
                <p className="text-[#F1F1F5] mt-1 leading-relaxed">{analysis.conclusion}</p>
                <div className="mt-1.5 pt-1.5 border-t border-[#A78BFA]/20 text-[10px] text-[#9294A3]">
                  Basis: {analysis.dataBasis}. Analytical commentary only — not financial advice.
                </div>
              </div>

              {!fullPage && (
                <button
                  type="button"
                  onClick={onOpenFullWorkspace}
                  className="w-full h-7 bg-[#14151E] hover:bg-[#1E202C] border border-[#272833] rounded text-[11px] text-[#A78BFA] font-medium transition-colors"
                >
                  Open Full AI Workspace
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
