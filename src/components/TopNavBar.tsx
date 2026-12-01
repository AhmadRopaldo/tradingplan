import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Bot,
  ChevronDown,
  Lock,
  Search,
  Settings,
  ShieldCheck,
  User,
  Wifi,
  WifiOff,
  Clock,
} from 'lucide-react';
import type {
  InstrumentQuote,
  IntegrationStatus,
  NavSectionId,
  NotificationItem,
  SymbolCode,
  WorkspaceId,
} from '../types/trading';
import { formatPrice, getActiveMarketSessions } from '../utils/tradingMath';

interface TopNavBarProps {
  activeWorkspace: WorkspaceId;
  onSelectWorkspace: (ws: WorkspaceId) => void;
  activeSymbol: SymbolCode;
  onSelectSymbol: (sym: SymbolCode) => void;
  quotes: InstrumentQuote[];
  integrationStatus: IntegrationStatus;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onNavigate: (section: NavSectionId) => void;
  readOnlyMode: boolean;
  userDisplayName: string;
  userMode: 'demo-readonly' | 'authenticated';
  onLockWorkspace: () => void;
}

const WORKSPACES: Array<{ id: WorkspaceId; label: string; account: string }> = [
  { id: 'main-desk', label: 'Main Desk', account: 'Demo Main · #510924' },
  { id: 'london-fx', label: 'FX London Scalp', account: 'FX London · #510988' },
  { id: 'macro-gold', label: 'Gold Macro Swing', account: 'All Accounts' },
];

export const TopNavBar: React.FC<TopNavBarProps> = ({
  activeWorkspace,
  onSelectWorkspace,
  activeSymbol,
  onSelectSymbol,
  quotes,
  integrationStatus,
  notifications,
  onMarkAllRead,
  onNavigate,
  readOnlyMode,
  userDisplayName,
  userMode,
  onLockWorkspace,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [wsOpen, setWsOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [sessionInfo, setSessionInfo] = useState(() => getActiveMarketSessions());

  const searchRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<HTMLDivElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const timer = setInterval(() => {
      setSessionInfo(getActiveMarketSessions());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) setSearchOpen(false);
      if (wsRef.current && !wsRef.current.contains(target)) setWsOpen(false);
      if (notifRef.current && !notifRef.current.contains(target)) setNotifOpen(false);
      if (profileRef.current && !profileRef.current.contains(target)) setProfileOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filteredQuotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return quotes;
    return quotes.filter(
      (item) =>
        item.symbol.toLowerCase().includes(q) ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
    );
  }, [quotes, searchQuery]);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const currentWorkspace = WORKSPACES.find((w) => w.id === activeWorkspace) ?? WORKSPACES[0];

  const aiReady =
    integrationStatus.ai.activeProvider === 'gemini'
      ? integrationStatus.ai.geminiServerConfigured
      : integrationStatus.ai.activeProvider === 'groq'
        ? integrationStatus.ai.groqConfigured
        : integrationStatus.ai.activeProvider === 'openrouter'
          ? integrationStatus.ai.openrouterConfigured
          : integrationStatus.ai.ollamaConfigured;

  return (
    <header className="h-12 w-full bg-[#14151E] border-b border-[#272833] px-3 flex items-center justify-between gap-3 shrink-0 z-30">
      {/* Left: Brand + Workspace Selector + Global Search */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => onNavigate('overview')}
          className="flex items-center gap-2 shrink-0 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#A78BFA] rounded-md px-1 py-0.5"
        >
          <svg
            width="22"
            height="22"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect x="2" y="2" width="20" height="20" rx="5" fill="#171822" stroke="#272833" strokeWidth="1.5" />
            <path d="M7 15V10M11 15V7M15 15V11M18 9L11 14L7 11" stroke="#6EE7A0" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="18" cy="8.5" r="1.5" fill="#A78BFA" />
          </svg>
          <span className="text-[14px] font-semibold tracking-tight text-[#F1F1F5] whitespace-nowrap">
            TradeSpace <span className="text-[#A78BFA]">AI</span>
          </span>
        </button>

        <div className="h-4 w-px bg-[#272833] hidden sm:block shrink-0" />

        {/* Workspace Selector */}
        <div ref={wsRef} className="relative hidden md:block">
          <button
            type="button"
            onClick={() => setWsOpen((v) => !v)}
            className="h-7 px-2.5 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded-md text-xs text-[#F1F1F5] flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <span className="text-[#9294A3]">Desk:</span>
            <span className="font-medium">{currentWorkspace.label}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#9294A3]" />
          </button>
          {wsOpen && (
            <div className="absolute left-0 mt-1.5 w-60 bg-[#171822] border border-[#272833] rounded-lg shadow-xl py-1 z-50">
              <div className="px-3 py-1.5 text-[11px] font-medium text-[#9294A3] border-b border-[#272833]">
                Select Trading Workspace
              </div>
              {WORKSPACES.map((ws) => (
                <button
                  key={ws.id}
                  type="button"
                  onClick={() => {
                    onSelectWorkspace(ws.id);
                    setWsOpen(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs flex flex-col gap-0.5 hover:bg-[#1F2130] transition-colors ${
                    ws.id === activeWorkspace ? 'bg-[#1D1F2D] text-[#F1F1F5]' : 'text-[#9294A3]'
                  }`}
                >
                  <span className="font-medium text-[#F1F1F5]">{ws.label}</span>
                  <span className="text-[11px] font-mono tabular-nums text-[#9294A3]">{ws.account}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Global Instrument Search */}
        <div ref={searchRef} className="relative w-44 sm:w-60 lg:w-64">
          <div className="relative flex items-center">
            <Search className="w-3.5 h-3.5 text-[#9294A3] absolute left-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder="Search instrument (e.g. XAUUSD)"
              aria-label="Global instrument search"
              className="w-full h-7 pl-8 pr-2 bg-[#0D0E16] border border-[#272833] focus:border-[#A78BFA] rounded-md text-xs text-[#F1F1F5] placeholder-[#9294A3] focus:outline-none transition-colors"
            />
          </div>
          {searchOpen && (
            <div className="absolute left-0 mt-1.5 w-72 bg-[#171822] border border-[#272833] rounded-lg shadow-xl py-1 z-50 max-h-72 overflow-y-auto">
              <div className="px-3 py-1.5 text-[11px] text-[#9294A3] border-b border-[#272833] flex items-center justify-between">
                <span>Instruments</span>
                <span>{filteredQuotes.length} matches</span>
              </div>
              {filteredQuotes.length === 0 ? (
                <div className="px-3 py-4 text-xs text-[#9294A3] text-center">No matching instruments</div>
              ) : (
                filteredQuotes.map((q) => (
                  <button
                    key={q.symbol}
                    type="button"
                    onClick={() => {
                      onSelectSymbol(q.symbol);
                      setSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className={`w-full px-3 py-2 flex items-center justify-between text-xs hover:bg-[#1F2130] transition-colors ${
                      q.symbol === activeSymbol ? 'bg-[#1D1F2D]' : ''
                    }`}
                  >
                    <div className="flex flex-col items-start">
                      <span className="font-mono font-semibold text-[#F1F1F5]">{q.symbol}</span>
                      <span className="text-[11px] text-[#9294A3] truncate max-w-[140px]">{q.name}</span>
                    </div>
                    <div className="flex flex-col items-end font-mono tabular-nums">
                      <span className="text-[#F1F1F5]">{formatPrice(q.price, q.symbol)}</span>
                      <span className={q.changePct >= 0 ? 'text-[#6EE7A0]' : 'text-[#EC5366]'}>
                        {q.changePct >= 0 ? '+' : ''}
                        {q.changePct.toFixed(2)}%
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right: Session, MT5 Status, AI Status, Notifications, Profile, Settings */}
      <div className="flex items-center gap-2 shrink-0">
        {/* Market Session Indicator */}
        <div
          className="hidden xl:flex items-center gap-1.5 h-7 px-2.5 bg-[#171822] border border-[#272833] rounded-md text-[11px] text-[#9294A3] whitespace-nowrap"
          title={`Active sessions: ${sessionInfo.activeList.join(', ') || 'Rollover'}`}
        >
          <Clock className="w-3.5 h-3.5 text-[#9294A3]" />
          <span className="text-[#F1F1F5] font-medium">{sessionInfo.primary}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{sessionInfo.utcClock}</span>
        </div>

        {/* MT5 Connection Status (Strictly real state) */}
        <button
          type="button"
          onClick={() => onNavigate('integrations')}
          title={
            integrationStatus.mt5.connected
              ? `Connected to ${integrationStatus.mt5.serverName}`
              : 'MetaTrader 5 bridge disconnected — running on Demo Feed'
          }
          className="h-7 px-2.5 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded-md text-[11px] flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          {integrationStatus.mt5.connected ? (
            <>
              <Wifi className="w-3.5 h-3.5 text-[#6EE7A0]" />
              <span className="text-[#6EE7A0] font-medium hidden sm:inline">MT5 Connected</span>
              <span className="text-[#6EE7A0] font-medium sm:hidden">MT5</span>
            </>
          ) : (
            <>
              <WifiOff className="w-3.5 h-3.5 text-[#9294A3]" />
              <span className="text-[#9294A3] hidden sm:inline">MT5: Demo Feed</span>
              <span className="text-[#9294A3] sm:hidden">Demo</span>
            </>
          )}
        </button>

        {/* AI Provider Status */}
        <button
          type="button"
          onClick={() => onNavigate('integrations')}
          title={`AI Provider: ${integrationStatus.ai.activeProvider.toUpperCase()} (${integrationStatus.ai.activeModel})`}
          className="hidden sm:flex h-7 px-2.5 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded-md text-[11px] items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <Bot className={`w-3.5 h-3.5 ${aiReady ? 'text-[#A78BFA]' : 'text-[#EC5366]'}`} />
          <span className={aiReady ? 'text-[#F1F1F5]' : 'text-[#EC5366]'}>
            {integrationStatus.ai.activeProvider.toUpperCase()}: {aiReady ? 'Ready' : 'Unconfigured'}
          </span>
        </button>

        {/* Read-Only Guard */}
        {readOnlyMode && (
          <div
            className="hidden lg:flex h-7 px-2 bg-[#171822] border border-[#272833] rounded-md text-[11px] text-[#9294A3] items-center gap-1 whitespace-nowrap"
            title="Live order execution is disabled. Workspace is in Read-Only mode."
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#6EE7A0]" />
            <span>Read-Only</span>
          </div>
        )}

        {/* Notifications */}
        <div ref={notifRef} className="relative">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            aria-label="Notifications"
            className="relative h-7 w-7 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded-md flex items-center justify-center text-[#9294A3] hover:text-[#F1F1F5] transition-colors"
          >
            <Bell className="w-3.5 h-3.5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#A78BFA] text-[#0D0E16] text-[9px] font-bold flex items-center justify-center tabular-nums">
                {unreadCount}
              </span>
            )}
          </button>
          {notifOpen && (
            <div className="absolute right-0 mt-1.5 w-80 bg-[#171822] border border-[#272833] rounded-lg shadow-xl z-50">
              <div className="px-3 py-2 border-b border-[#272833] flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F1F1F5]">Terminal Alerts</span>
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="text-[11px] text-[#A78BFA] hover:underline"
                >
                  Mark all read
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto divide-y divide-[#272833]">
                {notifications.map((n) => (
                  <div key={n.id} className={`px-3 py-2.5 text-xs ${n.read ? 'opacity-70' : 'bg-[#1B1C28]'}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-[#F1F1F5]">{n.title}</span>
                      <span className="text-[10px] font-mono text-[#9294A3] whitespace-nowrap">{n.time}</span>
                    </div>
                    <p className="text-[11px] text-[#9294A3] mt-0.5">{n.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Account Profile */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className="h-7 px-2 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded-md flex items-center gap-1.5 text-xs text-[#F1F1F5] transition-colors whitespace-nowrap"
          >
            <User className="w-3.5 h-3.5 text-[#A78BFA]" />
            <span className="hidden md:inline max-w-[100px] truncate">{userDisplayName}</span>
            <ChevronDown className="w-3 h-3 text-[#9294A3]" />
          </button>
          {profileOpen && (
            <div className="absolute right-0 mt-1.5 w-56 bg-[#171822] border border-[#272833] rounded-lg shadow-xl py-1 z-50">
              <div className="px-3 py-2 border-b border-[#272833]">
                <div className="text-xs font-semibold text-[#F1F1F5]">{userDisplayName}</div>
                <div className="text-[11px] text-[#9294A3]">
                  {userMode === 'authenticated' ? 'Authenticated Session' : 'Demo Read-Only Session'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onNavigate('integrations');
                }}
                className="w-full text-left px-3 py-2 text-xs text-[#F1F1F5] hover:bg-[#1F2130]"
              >
                Broker &amp; AI Integrations
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onNavigate('settings');
                }}
                className="w-full text-left px-3 py-2 text-xs text-[#F1F1F5] hover:bg-[#1F2130]"
              >
                Workspace Settings
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onLockWorkspace();
                }}
                className="w-full text-left px-3 py-2 text-xs text-[#EC5366] hover:bg-[#1F2130] flex items-center gap-1.5 border-t border-[#272833]"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Lock / Switch Account</span>
              </button>
            </div>
          )}
        </div>

        {/* Settings */}
        <button
          type="button"
          onClick={() => onNavigate('settings')}
          aria-label="Settings"
          className="h-7 w-7 bg-[#171822] hover:bg-[#1E202C] border border-[#272833] rounded-md flex items-center justify-center text-[#9294A3] hover:text-[#F1F1F5] transition-colors"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
