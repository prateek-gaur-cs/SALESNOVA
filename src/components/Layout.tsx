import React, { useState } from 'react';
import {
  BarChart3,
  Bot,
  Building2,
  Database,
  DollarSign,
  FileSpreadsheet,
  Globe2,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ReceiptText,
  Settings,
  Sparkles,
  TerminalSquare,
  TrendingUp,
  UploadCloud,
  UserCircle2,
  Users,
  X,
} from 'lucide-react';
import type { BusinessProfile, DatasetSummary, NavPageId, UserProfile } from '../types/salesnova';

export interface NavItemDef {
  id: NavPageId;
  label: string;
  section: 'Analytics' | 'Data & Operations' | 'Intelligence & Exports' | 'Account';
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItemDef[] = [
  { id: 'dashboard', label: 'Dashboard', section: 'Analytics', icon: LayoutDashboard },
  { id: 'sales-analytics', label: 'Sales Analytics', section: 'Analytics', icon: TrendingUp },
  { id: 'revenue-analysis', label: 'Revenue Analysis', section: 'Analytics', icon: DollarSign },
  { id: 'product-performance', label: 'Product Performance', section: 'Analytics', icon: Package },
  { id: 'category-analysis', label: 'Category Analysis', section: 'Analytics', icon: Layers },
  { id: 'customer-analytics', label: 'Customer Analytics', section: 'Analytics', icon: Users },
  { id: 'regional-analytics', label: 'Regional Analytics', section: 'Analytics', icon: Globe2 },
  {
    id: 'orders-transactions',
    label: 'Orders & Transactions',
    section: 'Data & Operations',
    icon: ReceiptText,
  },
  { id: 'data-management', label: 'Data Management', section: 'Data & Operations', icon: Database },
  { id: 'data-cleaning', label: 'Data Cleaning', section: 'Data & Operations', icon: Sparkles },
  {
    id: 'ai-insights',
    label: 'AI Business Insights',
    section: 'Intelligence & Exports',
    icon: Bot,
  },
  {
    id: 'sql-analytics',
    label: 'SQL Analytics',
    section: 'Intelligence & Exports',
    icon: TerminalSquare,
  },
  {
    id: 'reports-exports',
    label: 'Reports & Exports',
    section: 'Intelligence & Exports',
    icon: FileSpreadsheet,
  },
  { id: 'business-settings', label: 'Business Settings', section: 'Account', icon: Settings },
  { id: 'user-profile', label: 'User Profile', section: 'Account', icon: UserCircle2 },
];

const SECTIONS: NavItemDef['section'][] = [
  'Analytics',
  'Data & Operations',
  'Intelligence & Exports',
  'Account',
];

interface LayoutProps {
  activePage: NavPageId;
  onNavigate: (page: NavPageId) => void;
  user: UserProfile;
  businesses: BusinessProfile[];
  activeBusiness: BusinessProfile;
  onSelectBusiness: (id: number) => void;
  activeDataset: DatasetSummary | null;
  onSignOut: () => void;
  toast: { type: 'success' | 'error' | 'info'; message: string } | null;
  onDismissToast: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  activePage,
  onNavigate,
  user,
  businesses,
  activeBusiness,
  onSelectBusiness,
  activeDataset,
  onSignOut,
  toast,
  onDismissToast,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const activeNav = NAV_ITEMS.find((n) => n.id === activePage) ?? NAV_ITEMS[0];

  const handleNav = (id: NavPageId) => {
    onNavigate(id);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#14264B] text-white select-none">
      {/* Brand Header */}
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 bg-[#0B1530]">
        <button
          type="button"
          onClick={() => handleNav('dashboard')}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="w-8 h-8 rounded-lg bg-[#3B82F6] flex items-center justify-center shrink-0">
            <BarChart3 className="w-4 h-4 text-white" />
          </div>
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
            SALESNOVA
          </span>
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-slate-300 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Business Switcher */}
      <div className="px-4 py-3.5 border-b border-white/10 bg-[#101D3A]/60">
        <label className="block text-[11px] font-medium text-slate-400 mb-1.5">
          Business Workspace
        </label>
        <div className="relative">
          <Building2 className="w-3.5 h-3.5 text-[#93C5FD] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <select
            value={activeBusiness.id}
            onChange={(e) => onSelectBusiness(Number(e.target.value))}
            aria-label="Switch business workspace"
            className="w-full pl-8 pr-3 py-1.5 text-xs font-medium text-white bg-[#14264B] border border-white/15 rounded-md focus:outline-none focus:border-[#3B82F6] truncate"
          >
            {businesses.map((b) => (
              <option key={b.id} value={b.id} className="bg-[#0B1530] text-white">
                {b.name} ({b.currency})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Navigation Sections */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        {SECTIONS.map((section) => {
          const items = NAV_ITEMS.filter((n) => n.section === section);
          return (
            <div key={section}>
              <p className="px-2.5 mb-1.5 text-[11px] font-medium text-slate-400">{section}</p>
              <div className="space-y-0.5">
                {items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activePage === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNav(item.id)}
                      className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] font-medium transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#3B82F6] text-white shadow-xs'
                          : 'text-slate-200/85 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-[#93C5FD]'}`} />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Account Footer */}
      <div className="p-4 border-t border-white/10 bg-[#101D3A]/80">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => handleNav('user-profile')}
            className="flex items-center gap-2.5 min-w-0 text-left group"
          >
            <div className="w-8 h-8 rounded-full bg-[#244A7C] flex items-center justify-center text-xs font-semibold text-white shrink-0">
              {(user.fullName || user.email).slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-white truncate group-hover:text-[#93C5FD] transition-colors">
                {user.fullName || 'Account Owner'}
              </p>
              <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
            </div>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign Out"
            aria-label="Sign Out"
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F4F7FC] text-[#0B1530]">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-[252px] shrink-0 fixed inset-y-0 left-0 z-30 border-r border-[#0B1530]/20">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0B1530]/60"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <div className="relative w-[268px] max-w-[82vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-[252px] min-w-0 flex flex-col min-h-screen">
        {/* Top Bar (Clean Breadcrumb + Dataset Context + Primary Action) */}
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200/90 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 truncate max-w-[180px]">
                {activeBusiness.name}
              </span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <h1 className="font-display text-base sm:text-lg font-bold text-[#0B1530] truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {activeDataset && (
              <div className="hidden md:flex items-center gap-2 text-xs text-slate-500">
                <span className="truncate max-w-[200px] font-medium text-[#0B1530]">
                  {activeDataset.name}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    activeDataset.isDemo
                      ? 'font-semibold text-[#D97706]'
                      : 'font-semibold text-[#16A34A]'
                  }
                >
                  {activeDataset.isDemo ? 'Demo Data' : 'Live Business Data'}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => onNavigate('data-management')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0B1530] text-white text-xs font-semibold hover:bg-[#14264B] transition-colors whitespace-nowrap shrink-0"
            >
              <UploadCloud className="w-3.5 h-3.5" />
              <span>Upload Data</span>
            </button>
          </div>
        </header>

        {/* Demo Mode Transparency Strip (only when viewing Demo Data) */}
        {activeDataset?.isDemo && (
          <div className="bg-[#FFFBEB] border-b border-amber-200/80 px-4 sm:px-6 lg:px-8 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <p>
              Viewing <strong className="font-semibold">Demo Retail Dataset</strong>. Demo records
              are isolated from real business uploads—upload your own CSV or Excel file to analyze
              your actual store performance.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('data-management')}
              className="font-semibold text-[#244A7C] hover:text-[#0B1530] underline underline-offset-2 whitespace-nowrap"
            >
              Upload Real Dataset
            </button>
          </div>
        )}

        {/* Toast Notification */}
        {toast && (
          <div className="px-4 sm:px-6 lg:px-8 pt-4">
            <div
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-sm ${
                toast.type === 'error'
                  ? 'bg-red-50 border-red-200 text-[#DC2626]'
                  : toast.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-[#16A34A]'
                    : 'bg-blue-50 border-blue-200 text-[#244A7C]'
              }`}
            >
              <span className="font-medium">{toast.message}</span>
              <button
                type="button"
                onClick={onDismissToast}
                className="p-1 hover:opacity-75"
                aria-label="Dismiss notification"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Page Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1480px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
