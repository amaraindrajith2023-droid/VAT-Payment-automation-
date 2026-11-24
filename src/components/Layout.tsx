import React, { useState } from 'react';
import {
  LayoutDashboard,
  FileSpreadsheet,
  History,
  BarChart3,
  Sparkles,
  Settings,
  Menu,
  X,
  RefreshCw,
  ShieldCheck,
  ExternalLink
} from 'lucide-react';
import type { PageId } from '../types/vat.ts';

export const NAV_ITEMS: Array<{
  id: PageId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Executive Dashboard', icon: LayoutDashboard },
  { id: 'processing', label: 'VAT Processing Centre', icon: FileSpreadsheet },
  { id: 'history', label: 'VAT Return History', icon: History },
  { id: 'bi', label: 'Business Intelligence', icon: BarChart3 },
  { id: 'assistant', label: 'VAT Intelligence Assistant', icon: Sparkles },
  { id: 'settings', label: 'Settings', icon: Settings }
];

interface LayoutProps {
  activePage: PageId;
  onNavigate: (page: PageId) => void;
  companyName: string;
  vatRate: number;
  pendingCount: number;
  loading: boolean;
  onRefresh: () => void;
  children: React.ReactNode;
}

export default function Layout({
  activePage,
  onNavigate,
  companyName,
  vatRate,
  pendingCount,
  loading,
  onRefresh,
  children
}: LayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const currentNav = NAV_ITEMS.find((item) => item.id === activePage) || NAV_ITEMS[0];

  const renderSidebar = () => (
    <div className="flex flex-col h-full bg-slate-900 text-slate-100 border-r border-slate-800">
      <div className="px-5 py-5 border-b border-slate-800 flex items-center justify-between">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            setMobileOpen(false);
          }}
          className="flex items-center gap-3 text-left"
        >
          <div className="w-9 h-9 rounded-lg bg-[#1976d2] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <span className="font-bold text-base tracking-tight text-white whitespace-nowrap">
            VATFlow AI
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-[#1976d2] text-white'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'processing' && pendingCount > 0 && (
                <span className="ml-2 text-xs font-semibold tabular-nums text-[#ed6c02] bg-orange-950/70 px-1.5 py-0.5 rounded">
                  {pendingCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-800 space-y-3 text-xs">
        <div className="flex items-center justify-between text-slate-400">
          <span>Finnish Standard VAT</span>
          <span className="font-mono font-semibold text-slate-200 tabular-nums">
            {Number(vatRate || 25.5).toFixed(1)}%
          </span>
        </div>
        <a
          href="https://www.vero.fi/en/e-file/mytax/"
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors whitespace-nowrap"
        >
          <span>Vero MyTax Portal</span>
          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
        </a>
        <div className="text-center text-[11px] text-slate-500">VATFlow AI v1.0</div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {renderSidebar()}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-64 max-w-[85vw] h-full z-10">
            {renderSidebar()}
          </aside>
        </div>
      )}

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200 px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-500 truncate hidden sm:inline">
                {companyName || 'Finnish Entity'}
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                {currentNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#1976d2]' : ''}`} />
              <span>Sync Data</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
