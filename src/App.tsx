import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GripHorizontal } from 'lucide-react';
import { TopNavBar } from './components/TopNavBar';
import { SidebarNav } from './components/SidebarNav';
import { TradingChartPanel } from './components/TradingChartPanel';
import { PerformancePanel } from './components/PerformancePanel';
import { MarketIntelligencePanel } from './components/MarketIntelligencePanel';
import { TradingJournalPanel } from './components/TradingJournalPanel';
import { AIAnalystPanel } from './components/AIAnalystPanel';
import { ReportCenterView } from './components/ReportCenterView';
import { AuthLockModal } from './components/AuthLockModal';
import {
  EconomicCalendarView,
  IntegrationsView,
  PerformanceAnalyticsView,
  RiskManagementView,
  SettingsView,
  WatchlistView,
} from './components/SecondaryViews';
import type {
  AIAnalysisResult,
  CandlePoint,
  EconomicEvent,
  InstrumentQuote,
  IntegrationStatus,
  NavSectionId,
  NotificationItem,
  PerformancePeriod,
  ReportHistoryItem,
  SymbolCode,
  Timeframe,
  TradeRecord,
  WorkspaceId,
} from './types/trading';
import { computePerformanceMetrics, filterTradesByPeriod } from './utils/tradingMath';

interface SessionState {
  token: string;
  userId: string;
  displayName: string;
  mode: 'demo-readonly' | 'authenticated';
}

const DEFAULT_STATUS: IntegrationStatus = {
  mt5: {
    connected: false,
    mode: 'demo',
    accountId: 'Demo-510924',
    serverName: 'Demo-Server (Read-Only)',
    lastVerifiedAt: null,
    error: null,
  },
  ai: {
    activeProvider: 'gemini',
    activeModel: 'gemini-4-hydrogen',
    geminiServerConfigured: false,
    groqConfigured: false,
    openrouterConfigured: false,
    ollamaConfigured: false,
    ollamaUrl: 'http://127.0.0.1:11434',
  },
  marketData: {
    sourceLabel: 'Demo Feed (Simulated)',
    isDemo: true,
    tradingViewWidgetEnabled: false,
  },
};

export default function App() {
  // Authentication state (Bearer token kept strictly in React memory)
  const [session, setSession] = useState<SessionState | null>(null);
  const [locked, setLocked] = useState(false);
  const [hasCustomPasscode, setHasCustomPasscode] = useState(false);
  const [bootstrapping, setBootstrapping] = useState(true);

  // Navigation & Workspace state
  const [activeSection, setActiveSection] = useState<NavSectionId>('overview');
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>('main-desk');
  const [sidebarExpanded, setSidebarExpanded] = useState(false);
  const [mobileOverviewTab, setMobileOverviewTab] = useState<
    'chart' | 'metrics' | 'scanner' | 'ai' | 'journal'
  >('chart');

  // Market & Chart state
  const [activeSymbol, setActiveSymbol] = useState<SymbolCode>('XAUUSD');
  const [timeframe, setTimeframe] = useState<Timeframe>('1H');
  const [quotes, setQuotes] = useState<InstrumentQuote[]>([]);
  const [candles, setCandles] = useState<CandlePoint[]>([]);
  const [chartLoading, setChartLoading] = useState(false);
  const [chartFullscreen, setChartFullscreen] = useState(false);
  const [showAiOverlay, setShowAiOverlay] = useState(true);

  // Performance & Journal state
  const [trades, setTrades] = useState<TradeRecord[]>([]);
  const [period, setPeriod] = useState<PerformancePeriod>('30D');
  const [calendarEvents, setCalendarEvents] = useState<EconomicEvent[]>([]);
  const [integrationStatus, setIntegrationStatus] = useState<IntegrationStatus>(DEFAULT_STATUS);

  // AI Analyst state
  const [aiAnalysis, setAiAnalysis] = useState<AIAnalysisResult | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // Reports & Notifications
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportHistory, setReportHistory] = useState<ReportHistoryItem[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([
    {
      id: 'n-1',
      title: 'Workspace in Read-Only Mode',
      detail: 'Live broker execution is locked. Demo market & journal data active until MT5 Bridge is verified.',
      time: 'Now',
      read: false,
      category: 'system',
    },
    {
      id: 'n-2',
      title: 'Upcoming High-Impact Macro',
      detail: 'USD ISM Manufacturing PMI & JOLTS Job Openings scheduled this session.',
      time: '15m ago',
      read: false,
      category: 'market',
    },
  ]);

  // Panel collapse & vertical resize state
  const [perfCollapsed, setPerfCollapsed] = useState(false);
  const [intelCollapsed, setIntelCollapsed] = useState(false);
  const [journalCollapsed, setJournalCollapsed] = useState(false);
  const [aiCollapsed, setAiCollapsed] = useState(false);
  const [topRowHeight, setTopRowHeight] = useState(440);
  const draggingRef = useRef(false);

  // Settings
  const [maxDailyDrawdownPct, setMaxDailyDrawdownPct] = useState(5.0);
  const [readOnlyMode, setReadOnlyMode] = useState(true);

  const authFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      if (session?.token) {
        headers.set('Authorization', `Bearer ${session.token}`);
      }
      return fetch(url, { ...init, headers });
    },
    [session?.token]
  );

  // Bootstrap initial workspace session immediately
  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const statusRes = await fetch('/api/auth/session');
        const statusJson = (await statusRes.json()) as { hasCustomPasscode?: boolean };
        if (active) setHasCustomPasscode(Boolean(statusJson.hasCustomPasscode));

        const res = await fetch('/api/auth/session', { method: 'POST' });
        if (res.ok && active) {
          const data = (await res.json()) as {
            token: string;
            session: { userId: string; displayName: string; mode: 'demo-readonly' | 'authenticated' };
          };
          setSession({
            token: data.token,
            userId: data.session.userId,
            displayName: data.session.displayName,
            mode: data.session.mode,
          });
        }
      } finally {
        if (active) setBootstrapping(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, []);

  // Load workspace data once authenticated
  const loadWorkspaceData = useCallback(async () => {
    if (!session?.token) return;
    const [qRes, jRes, cRes, sRes] = await Promise.all([
      authFetch('/api/market/quotes'),
      authFetch('/api/journal'),
      authFetch('/api/calendar'),
      authFetch('/api/integrations/status'),
    ]);
    if (qRes.ok) {
      const qJson = (await qRes.json()) as { quotes: InstrumentQuote[] };
      setQuotes(qJson.quotes);
    }
    if (jRes.ok) {
      const jJson = (await jRes.json()) as { trades: TradeRecord[] };
      setTrades(jJson.trades);
    }
    if (cRes.ok) {
      const cJson = (await cRes.json()) as { events: EconomicEvent[] };
      setCalendarEvents(cJson.events);
    }
    if (sRes.ok) {
      const sJson = (await sRes.json()) as IntegrationStatus;
      setIntegrationStatus(sJson);
    }
  }, [authFetch, session?.token]);

  useEffect(() => {
    loadWorkspaceData();
  }, [loadWorkspaceData]);

  // Load OHLC candles when symbol/timeframe changes
  const loadCandles = useCallback(
    async (silent = false) => {
      if (!session?.token) return;
      if (!silent) setChartLoading(true);
      try {
        const res = await authFetch(
          `/api/market/ohlc?symbol=${encodeURIComponent(activeSymbol)}&timeframe=${encodeURIComponent(timeframe)}`
        );
        if (res.ok) {
          const data = (await res.json()) as { candles: CandlePoint[] };
          setCandles(data.candles);
        }
      } finally {
        if (!silent) setChartLoading(false);
      }
    },
    [authFetch, session?.token, activeSymbol, timeframe]
  );

  useEffect(() => {
    loadCandles(false);
  }, [loadCandles]);

  // Live refresh ticker every 6 seconds
  useEffect(() => {
    if (!session?.token || locked) return;
    const interval = setInterval(() => {
      authFetch('/api/market/quotes')
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { quotes?: InstrumentQuote[] } | null) => {
          if (d?.quotes) setQuotes(d.quotes);
        })
        .catch(() => undefined);
      loadCandles(true);
    }, 6000);
    return () => clearInterval(interval);
  }, [session?.token, locked, authFetch, loadCandles]);

  // Drag-resize handler between Row 1 and Row 2
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!draggingRef.current) return;
      const next = Math.min(620, Math.max(300, e.clientY - 76));
      setTopRowHeight(next);
    };
    const onMouseUp = () => {
      draggingRef.current = false;
    };
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  // Workspace account filter & performance metrics
  const workspaceAccountFilter = useMemo(() => {
    if (activeWorkspace === 'london-fx') return 'FX London · #510988';
    return 'ALL';
  }, [activeWorkspace]);

  const handleSelectWorkspace = (ws: WorkspaceId) => {
    setActiveWorkspace(ws);
    if (ws === 'london-fx') setActiveSymbol('EURUSD');
    else if (ws === 'macro-gold') setActiveSymbol('XAUUSD');
  };

  const periodTrades = useMemo(
    () => filterTradesByPeriod(trades, period, workspaceAccountFilter),
    [trades, period, workspaceAccountFilter]
  );

  const metrics = useMemo(() => computePerformanceMetrics(periodTrades, 100000), [periodTrades]);

  // AI Analyst execution
  const handleRunAIAnalysis = async (
    mode: AIAnalysisResult['mode'],
    customQuestion?: string,
    focusedTradeId?: string
  ) => {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await authFetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: activeSymbol,
          timeframe,
          mode,
          customQuestion,
          focusedTradeId,
          provider: integrationStatus.ai.activeProvider,
          model: integrationStatus.ai.activeModel,
        }),
      });
      const data = (await res.json()) as { analysis?: AIAnalysisResult; error?: string };
      if (!res.ok || !data.analysis) {
        setAiError(data.error || 'AI analysis failed.');
        return;
      }
      setAiAnalysis(data.analysis);
      setShowAiOverlay(true);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Network error calling AI service.');
    } finally {
      setAiLoading(false);
    }
  };

  // Trade Journal mutations
  const handleUpdateTradeNotes = async (tradeId: string, notes: string, setupTag: string) => {
    const res = await authFetch(`/api/journal/${encodeURIComponent(tradeId)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes, setupTag }),
    });
    if (res.ok) {
      const data = (await res.json()) as { trade: TradeRecord };
      setTrades((prev) => prev.map((t) => (t.id === tradeId ? data.trade : t)));
    }
  };

  const handleAddTrade = async (payload: Partial<TradeRecord>) => {
    const res = await authFetch('/api/journal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as { trade: TradeRecord };
      setTrades((prev) => [data.trade, ...prev]);
    }
  };

  // Auth Lock / Unlock handlers
  const handleUnlockDemo = async () => {
    const res = await fetch('/api/auth/session', { method: 'POST' });
    const data = (await res.json()) as {
      token: string;
      session: { userId: string; displayName: string; mode: 'demo-readonly' | 'authenticated' };
    };
    setSession({
      token: data.token,
      userId: data.session.userId,
      displayName: data.session.displayName,
      mode: data.session.mode,
    });
    setLocked(false);
  };

  const handleLoginPasscode = async (passcode: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = (await res.json()) as {
      token?: string;
      session?: { userId: string; displayName: string; mode: 'demo-readonly' | 'authenticated' };
      error?: string;
    };
    if (!res.ok || !data.token || !data.session) {
      throw new Error(data.error || 'Invalid passcode.');
    }
    setSession({
      token: data.token,
      userId: data.session.userId,
      displayName: data.session.displayName,
      mode: data.session.mode,
    });
    setLocked(false);
  };

  const handleClaimPasscode = async (passcode: string) => {
    const res = await fetch('/api/auth/claim-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode }),
    });
    const data = (await res.json()) as {
      token?: string;
      session?: { userId: string; displayName: string; mode: 'demo-readonly' | 'authenticated' };
      error?: string;
    };
    if (!res.ok || !data.token || !data.session) {
      throw new Error(data.error || 'Could not set passcode.');
    }
    setHasCustomPasscode(true);
    setSession({
      token: data.token,
      userId: data.session.userId,
      displayName: data.session.displayName,
      mode: data.session.mode,
    });
    setLocked(false);
  };

  if (bootstrapping) {
    return (
      <div className="min-h-screen bg-[#0D0E16] text-[#9294A3] flex items-center justify-center text-xs font-mono">
        Initializing TradeSpace AI terminal...
      </div>
    );
  }

  if (locked || !session) {
    return (
      <AuthLockModal
        hasCustomPasscode={hasCustomPasscode}
        onUnlockDemo={handleUnlockDemo}
        onLoginPasscode={handleLoginPasscode}
        onClaimPasscode={handleClaimPasscode}
      />
    );
  }

  // Dynamic column widths when secondary panels collapse
  const chartColSpan =
    perfCollapsed && intelCollapsed
      ? 'lg:col-span-12'
      : perfCollapsed
        ? 'lg:col-span-9'
        : intelCollapsed
          ? 'lg:col-span-10'
          : 'lg:col-span-7';

  const journalColSpan = aiCollapsed ? 'lg:col-span-12' : 'lg:col-span-9';

  return (
    <div className="min-h-screen h-screen bg-[#0D0E16] text-[#F1F1F5] flex flex-col overflow-hidden">
      {/* Top Navigation */}
      <TopNavBar
        activeWorkspace={activeWorkspace}
        onSelectWorkspace={handleSelectWorkspace}
        activeSymbol={activeSymbol}
        onSelectSymbol={(sym) => {
          setActiveSymbol(sym);
          if (activeSection !== 'overview' && activeSection !== 'terminal') {
            setActiveSection('overview');
          }
        }}
        quotes={quotes}
        integrationStatus={integrationStatus}
        notifications={notifications}
        onMarkAllRead={() =>
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
        }
        onNavigate={(sec) => setActiveSection(sec)}
        readOnlyMode={readOnlyMode}
        userDisplayName={session.displayName}
        userMode={session.mode}
        onLockWorkspace={() => setLocked(true)}
      />

      {/* Main Shell: Sidebar + Content Viewport */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <SidebarNav
          activeSection={activeSection}
          onSelectSection={(sec) => setActiveSection(sec)}
          expanded={sidebarExpanded}
          onToggleExpand={() => setSidebarExpanded((v) => !v)}
        />

        <main className="flex-1 overflow-y-auto p-2.5 pb-16 md:pb-3 space-y-2.5">
          {/* OVERVIEW WORKSPACE (12-column terminal) */}
          {activeSection === 'overview' && (
            <>
              {/* Mobile Compact Switcher (< md) */}
              <div className="md:hidden grid grid-cols-5 gap-1 bg-[#14151E] p-1 rounded-md border border-[#272833] text-[11px]">
                {(
                  [
                    ['chart', 'Chart'],
                    ['metrics', 'Stats'],
                    ['scanner', 'Markets'],
                    ['ai', 'AI'],
                    ['journal', 'Journal'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMobileOverviewTab(id)}
                    className={`py-1.5 rounded text-center ${
                      mobileOverviewTab === id
                        ? 'bg-[#272833] text-[#F1F1F5] font-semibold'
                        : 'text-[#9294A3]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* Row 1: Chart (7 cols) + Performance (2 cols) + Market Intelligence (3 cols) */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-stretch">
                {/* Main Trading Chart */}
                <div
                  className={`${chartColSpan} md:col-span-12 ${
                    mobileOverviewTab !== 'chart' ? 'hidden md:block' : ''
                  }`}
                >
                  <TradingChartPanel
                    symbol={activeSymbol}
                    onSelectSymbol={setActiveSymbol}
                    timeframe={timeframe}
                    onSelectTimeframe={setTimeframe}
                    quotes={quotes}
                    candles={candles}
                    loading={chartLoading}
                    sourceLabel={integrationStatus.marketData.sourceLabel}
                    isDemo={integrationStatus.marketData.isDemo}
                    trades={trades}
                    aiAnalysis={aiAnalysis}
                    showAiOverlay={showAiOverlay}
                    onToggleAiOverlay={() => setShowAiOverlay((v) => !v)}
                    isFullscreen={chartFullscreen}
                    onToggleFullscreen={() => setChartFullscreen((v) => !v)}
                    heightPx={Math.max(240, topRowHeight - 76)}
                  />
                </div>

                {/* Performance Metrics Panel */}
                <div
                  className={`lg:col-span-2 md:col-span-6 ${
                    perfCollapsed ? 'lg:col-span-12 xl:col-span-2' : ''
                  } ${mobileOverviewTab !== 'metrics' ? 'hidden md:block' : ''}`}
                >
                  <PerformancePanel
                    metrics={metrics}
                    period={period}
                    onSelectPeriod={setPeriod}
                    collapsed={perfCollapsed}
                    onToggleCollapse={() => setPerfCollapsed((v) => !v)}
                    heightPx={topRowHeight}
                  />
                </div>

                {/* Market Intelligence Panel */}
                <div
                  className={`lg:col-span-3 md:col-span-6 ${
                    intelCollapsed ? 'lg:col-span-12 xl:col-span-3' : ''
                  } ${mobileOverviewTab !== 'scanner' ? 'hidden md:block' : ''}`}
                >
                  <MarketIntelligencePanel
                    quotes={quotes}
                    activeSymbol={activeSymbol}
                    onSelectSymbol={setActiveSymbol}
                    collapsed={intelCollapsed}
                    onToggleCollapse={() => setIntelCollapsed((v) => !v)}
                    tradingViewEnabled={integrationStatus.marketData.tradingViewWidgetEnabled}
                    heightPx={topRowHeight}
                  />
                </div>
              </div>

              {/* Resizable Horizontal Divider (Desktop) */}
              <div
                role="separator"
                aria-orientation="horizontal"
                title="Drag to resize chart and journal height"
                onMouseDown={() => {
                  draggingRef.current = true;
                }}
                className="hidden lg:flex h-2 items-center justify-center cursor-row-resize group"
              >
                <div className="w-16 h-1 rounded-full bg-[#272833] group-hover:bg-[#A78BFA] transition-colors flex items-center justify-center">
                  <GripHorizontal className="w-3 h-3 text-[#9294A3] opacity-0 group-hover:opacity-100" />
                </div>
              </div>

              {/* Row 2: Trading Journal (9 cols) + AI Market Analyst (3 cols) */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start">
                <div
                  className={`${journalColSpan} md:col-span-12 ${
                    mobileOverviewTab !== 'journal' ? 'hidden md:block' : ''
                  }`}
                >
                  <TradingJournalPanel
                    trades={
                      workspaceAccountFilter === 'ALL'
                        ? trades
                        : trades.filter((t) => t.account === workspaceAccountFilter)
                    }
                    isDemo={integrationStatus.marketData.isDemo}
                    onSelectSymbol={setActiveSymbol}
                    onEvaluateTradeWithAI={(trade) => {
                      setActiveSymbol(trade.symbol);
                      handleRunAIAnalysis(
                        'trades',
                        `Evaluate ticket ${trade.ticketId} (${trade.side} ${trade.symbol} @ ${trade.entryPrice}, setup: ${trade.setupTag}).`,
                        trade.id
                      );
                    }}
                    onUpdateTradeNotes={handleUpdateTradeNotes}
                    onAddTrade={handleAddTrade}
                    onOpenReportModal={() => setReportModalOpen(true)}
                    collapsed={journalCollapsed}
                    onToggleCollapse={() => setJournalCollapsed((v) => !v)}
                  />
                </div>

                <div
                  className={`lg:col-span-3 md:col-span-12 ${
                    mobileOverviewTab !== 'ai' ? 'hidden md:block' : ''
                  }`}
                >
                  <AIAnalystPanel
                    symbol={activeSymbol}
                    timeframe={timeframe}
                    provider={integrationStatus.ai.activeProvider}
                    model={integrationStatus.ai.activeModel}
                    analysis={aiAnalysis}
                    loading={aiLoading}
                    error={aiError}
                    onRunAnalysis={(mode, q) => handleRunAIAnalysis(mode, q)}
                    onOpenFullWorkspace={() => setActiveSection('analyst')}
                    showAiOverlay={showAiOverlay}
                    onToggleAiOverlay={() => setShowAiOverlay((v) => !v)}
                    collapsed={aiCollapsed}
                    onToggleCollapse={() => setAiCollapsed((v) => !v)}
                  />
                </div>
              </div>
            </>
          )}

          {/* DEDICATED VIEWS */}
          {activeSection === 'terminal' && (
            <div className="space-y-2.5">
              <TradingChartPanel
                symbol={activeSymbol}
                onSelectSymbol={setActiveSymbol}
                timeframe={timeframe}
                onSelectTimeframe={setTimeframe}
                quotes={quotes}
                candles={candles}
                loading={chartLoading}
                sourceLabel={integrationStatus.marketData.sourceLabel}
                isDemo={integrationStatus.marketData.isDemo}
                trades={trades}
                aiAnalysis={aiAnalysis}
                showAiOverlay={showAiOverlay}
                onToggleAiOverlay={() => setShowAiOverlay((v) => !v)}
                isFullscreen={chartFullscreen}
                onToggleFullscreen={() => setChartFullscreen((v) => !v)}
                heightPx={540}
              />
              <TradingJournalPanel
                trades={trades.filter((t) => t.symbol === activeSymbol)}
                isDemo={integrationStatus.marketData.isDemo}
                onSelectSymbol={setActiveSymbol}
                onEvaluateTradeWithAI={(trade) => {
                  setActiveSection('analyst');
                  handleRunAIAnalysis('trades', `Evaluate ${trade.ticketId}`, trade.id);
                }}
                onUpdateTradeNotes={handleUpdateTradeNotes}
                onAddTrade={handleAddTrade}
                onOpenReportModal={() => setReportModalOpen(true)}
                collapsed={false}
                onToggleCollapse={() => undefined}
                fullPage
              />
            </div>
          )}

          {activeSection === 'intelligence' && (
            <MarketIntelligencePanel
              quotes={quotes}
              activeSymbol={activeSymbol}
              onSelectSymbol={(sym) => {
                setActiveSymbol(sym);
                setActiveSection('overview');
              }}
              collapsed={false}
              onToggleCollapse={() => undefined}
              tradingViewEnabled={integrationStatus.marketData.tradingViewWidgetEnabled}
              expandedView
            />
          )}

          {activeSection === 'analyst' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-5">
                <AIAnalystPanel
                  symbol={activeSymbol}
                  timeframe={timeframe}
                  provider={integrationStatus.ai.activeProvider}
                  model={integrationStatus.ai.activeModel}
                  analysis={aiAnalysis}
                  loading={aiLoading}
                  error={aiError}
                  onRunAnalysis={(mode, q) => handleRunAIAnalysis(mode, q)}
                  onOpenFullWorkspace={() => undefined}
                  showAiOverlay={showAiOverlay}
                  onToggleAiOverlay={() => setShowAiOverlay((v) => !v)}
                  collapsed={false}
                  onToggleCollapse={() => undefined}
                  fullPage
                />
              </div>
              <div className="lg:col-span-7">
                <TradingChartPanel
                  symbol={activeSymbol}
                  onSelectSymbol={setActiveSymbol}
                  timeframe={timeframe}
                  onSelectTimeframe={setTimeframe}
                  quotes={quotes}
                  candles={candles}
                  loading={chartLoading}
                  sourceLabel={integrationStatus.marketData.sourceLabel}
                  isDemo={integrationStatus.marketData.isDemo}
                  trades={trades}
                  aiAnalysis={aiAnalysis}
                  showAiOverlay={showAiOverlay}
                  onToggleAiOverlay={() => setShowAiOverlay((v) => !v)}
                  isFullscreen={chartFullscreen}
                  onToggleFullscreen={() => setChartFullscreen((v) => !v)}
                  heightPx={540}
                />
              </div>
            </div>
          )}

          {activeSection === 'journal' && (
            <TradingJournalPanel
              trades={trades}
              isDemo={integrationStatus.marketData.isDemo}
              onSelectSymbol={(sym) => {
                setActiveSymbol(sym);
                setActiveSection('overview');
              }}
              onEvaluateTradeWithAI={(trade) => {
                setActiveSymbol(trade.symbol);
                setActiveSection('analyst');
                handleRunAIAnalysis('trades', `Evaluate ${trade.ticketId}`, trade.id);
              }}
              onUpdateTradeNotes={handleUpdateTradeNotes}
              onAddTrade={handleAddTrade}
              onOpenReportModal={() => setActiveSection('reports')}
              collapsed={false}
              onToggleCollapse={() => undefined}
              fullPage
            />
          )}

          {activeSection === 'analytics' && (
            <PerformanceAnalyticsView trades={periodTrades} metrics={metrics} />
          )}

          {activeSection === 'risk' && (
            <RiskManagementView
              metrics={metrics}
              trades={trades}
              maxDailyDrawdownPct={maxDailyDrawdownPct}
              readOnlyMode={readOnlyMode}
            />
          )}

          {activeSection === 'calendar' && <EconomicCalendarView events={calendarEvents} />}

          {activeSection === 'reports' && (
            <ReportCenterView
              trades={trades}
              aiAnalysis={aiAnalysis}
              history={reportHistory}
              onAddHistory={(item) => setReportHistory((prev) => [item, ...prev])}
            />
          )}

          {activeSection === 'watchlist' && (
            <WatchlistView
              quotes={quotes}
              activeSymbol={activeSymbol}
              onOpenChart={(sym) => {
                setActiveSymbol(sym);
                setActiveSection('overview');
              }}
            />
          )}

          {activeSection === 'integrations' && (
            <IntegrationsView
              status={integrationStatus}
              authFetch={authFetch}
              onRefreshStatus={(next) => {
                setIntegrationStatus(next);
                loadWorkspaceData();
                loadCandles(true);
              }}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              defaultTimeframe={timeframe}
              onChangeDefaultTimeframe={setTimeframe}
              maxDailyDrawdownPct={maxDailyDrawdownPct}
              onChangeMaxDrawdown={setMaxDailyDrawdownPct}
              readOnlyMode={readOnlyMode}
              onChangeReadOnlyMode={setReadOnlyMode}
            />
          )}
        </main>
      </div>

      {/* Report Generator Modal triggered from Journal */}
      {reportModalOpen && (
        <ReportCenterView
          trades={trades}
          aiAnalysis={aiAnalysis}
          history={reportHistory}
          onAddHistory={(item) => setReportHistory((prev) => [item, ...prev])}
          isModal
          onCloseModal={() => setReportModalOpen(false)}
        />
      )}
    </div>
  );
}
