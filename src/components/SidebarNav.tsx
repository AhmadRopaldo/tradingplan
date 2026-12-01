import React from 'react';
import {
  LayoutDashboard,
  CandlestickChart,
  Radar,
  BrainCircuit,
  BookOpenText,
  TrendingUp,
  ShieldAlert,
  CalendarClock,
  FileSpreadsheet,
  Star,
  Plug,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import type { NavSectionId } from '../types/trading';

interface SidebarNavProps {
  activeSection: NavSectionId;
  onSelectSection: (section: NavSectionId) => void;
  expanded: boolean;
  onToggleExpand: () => void;
}

export const NAV_ITEMS: Array<{
  id: NavSectionId;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'overview', label: 'Overview', shortLabel: 'Home', icon: LayoutDashboard },
  { id: 'terminal', label: 'Trading Terminal', shortLabel: 'Chart', icon: CandlestickChart },
  { id: 'intelligence', label: 'Market Intelligence', shortLabel: 'Scanner', icon: Radar },
  { id: 'analyst', label: 'AI Analyst', shortLabel: 'AI', icon: BrainCircuit },
  { id: 'journal', label: 'Trading Journal', shortLabel: 'Journal', icon: BookOpenText },
  { id: 'analytics', label: 'Performance Analytics', shortLabel: 'Stats', icon: TrendingUp },
  { id: 'risk', label: 'Risk Management', shortLabel: 'Risk', icon: ShieldAlert },
  { id: 'calendar', label: 'Economic Calendar', shortLabel: 'Macro', icon: CalendarClock },
  { id: 'reports', label: 'Report Center', shortLabel: 'Reports', icon: FileSpreadsheet },
  { id: 'watchlist', label: 'Watchlist', shortLabel: 'Watch', icon: Star },
  { id: 'integrations', label: 'API Integrations', shortLabel: 'APIs', icon: Plug },
  { id: 'settings', label: 'Settings', shortLabel: 'Config', icon: Settings },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeSection,
  onSelectSection,
  expanded,
  onToggleExpand,
}) => {
  return (
    <>
      {/* Desktop & Tablet Sidebar */}
      <aside
        className={`hidden md:flex flex-col justify-between bg-[#14151E] border-r border-[#272833] shrink-0 transition-[width] duration-150 ${
          expanded ? 'w-52' : 'w-[52px]'
        }`}
      >
        <nav aria-label="Primary Workspace Navigation" className="py-2 px-1.5 flex flex-col gap-0.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = item.id === activeSection;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                title={!expanded ? item.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`group relative h-9 rounded-md flex items-center gap-2.5 px-2.5 text-xs transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#1D1F2D] text-[#F1F1F5] font-medium border border-[#2E3042]'
                    : 'text-[#9294A3] hover:text-[#F1F1F5] hover:bg-[#171822] border border-transparent'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active
                      ? item.id === 'analyst'
                        ? 'text-[#A78BFA]'
                        : 'text-[#6EE7A0]'
                      : 'text-[#9294A3] group-hover:text-[#F1F1F5]'
                  }`}
                />
                {expanded && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-1.5 border-t border-[#272833]">
          <button
            type="button"
            onClick={onToggleExpand}
            title={expanded ? 'Collapse sidebar' : 'Expand sidebar'}
            className="w-full h-8 rounded-md flex items-center justify-center gap-2 px-2 text-xs text-[#9294A3] hover:text-[#F1F1F5] hover:bg-[#171822] transition-colors"
          >
            {expanded ? (
              <>
                <PanelLeftClose className="w-4 h-4 shrink-0" />
                <span className="truncate">Collapse</span>
              </>
            ) : (
              <PanelLeftOpen className="w-4 h-4 shrink-0" />
            )}
          </button>
        </div>
      </aside>

      {/* Mobile Compact Bottom Tab Bar */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 h-13 bg-[#14151E] border-t border-[#272833] z-40 grid grid-cols-5 px-1"
      >
        {(
          [
            NAV_ITEMS[0],
            NAV_ITEMS[2],
            NAV_ITEMS[3],
            NAV_ITEMS[4],
            NAV_ITEMS[8],
          ] as typeof NAV_ITEMS
        ).map((item) => {
          const Icon = item.icon;
          const active = item.id === activeSection;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] ${
                active ? 'text-[#F1F1F5] font-medium' : 'text-[#9294A3]'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#6EE7A0]' : ''}`} />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
