import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut as firebaseSignOut } from 'firebase/auth';
import { BarChart3 } from 'lucide-react';
import { auth } from './lib/firebase';
import { apiFetch, getMemorySessionToken, setSessionToken } from './lib/api';
import { AuthScreen, BusinessSetupScreen } from './components/AuthOnboarding';
import { Layout } from './components/Layout';
import { FilterBar } from './components/FilterBar';
import { EmptyDataState } from './components/EmptyDataState';
import { DashboardPage } from './pages/DashboardPage';
import {
  CategoryAnalysisPage,
  CustomerAnalyticsPage,
  ProductPerformancePage,
  RegionalAnalyticsPage,
  RevenueAnalysisPage,
  SalesAnalyticsPage,
} from './pages/AnalyticsDeepDivePages';
import { OrdersTransactionsPage } from './pages/OrdersTransactionsPage';
import { DataManagementPage } from './pages/DataManagementPage';
import { DataCleaningPage } from './pages/DataCleaningPage';
import { AiInsightsPage } from './pages/AiInsightsPage';
import { SqlAnalyticsPage } from './pages/SqlAnalyticsPage';
import { ReportsExportsPage } from './pages/ReportsExportsPage';
import { BusinessSettingsPage, UserProfilePage } from './pages/SettingsAndProfilePages';
import type {
  AiInsightStructured,
  AnalyticsFilters,
  AnalyticsResponse,
  BusinessProfile,
  NavPageId,
  UserProfile,
} from './types/salesnova';

const DEFAULT_FILTERS: AnalyticsFilters = {
  datePreset: 'all',
  startDate: '',
  endDate: '',
  category: 'all',
  region: 'all',
  product: 'all',
};

const FILTERABLE_PAGES = new Set<NavPageId>([
  'dashboard',
  'sales-analytics',
  'revenue-analysis',
  'product-performance',
  'category-analysis',
  'customer-analytics',
  'regional-analytics',
]);

export default function App() {
  const [authChecking, setAuthChecking] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [businesses, setBusinesses] = useState<BusinessProfile[]>([]);
  const [activeBusinessId, setActiveBusinessId] = useState<number | null>(null);
  const [activePage, setActivePage] = useState<NavPageId>('dashboard');

  const [filters, setFilters] = useState<AnalyticsFilters>(DEFAULT_FILTERS);
  const [analytics, setAnalytics] = useState<AnalyticsResponse | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [datasetVersion, setDatasetVersion] = useState(0);
  const [cachedInsights, setCachedInsights] = useState<AiInsightStructured | null>(null);
  const [toast, setToast] = useState<{
    type: 'success' | 'error' | 'info';
    message: string;
  } | null>(null);

  const notify = useCallback((type: 'success' | 'error' | 'info', message: string) => {
    setToast({ type, message });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 5500);
    return () => clearTimeout(t);
  }, [toast]);

  // Listen for existing Firebase Auth session on load
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser && !getMemorySessionToken()) {
        try {
          const data = await apiFetch<{ user: UserProfile; businesses: BusinessProfile[] }>(
            '/api/auth/me'
          );
          setUser(data.user);
          setBusinesses(data.businesses);
          setActiveBusinessId((prev) => prev ?? data.businesses[0]?.id ?? null);
        } catch {
          setUser(null);
          setBusinesses([]);
        }
      }
      setAuthChecking(false);
    });
    return () => unsub();
  }, []);

  const activeBusiness =
    businesses.find((b) => b.id === activeBusinessId) ?? businesses[0] ?? null;

  const fetchAnalytics = useCallback(async () => {
    if (!activeBusiness) {
      setAnalytics(null);
      return;
    }
    setLoadingAnalytics(true);
    try {
      const params = new URLSearchParams({
        datePreset: filters.datePreset,
        category: filters.category,
        region: filters.region,
        product: filters.product,
      });
      if (filters.datePreset === 'custom') {
        if (filters.startDate) params.set('startDate', filters.startDate);
        if (filters.endDate) params.set('endDate', filters.endDate);
      }
      const res = await apiFetch<AnalyticsResponse>(
        `/api/businesses/${activeBusiness.id}/analytics?${params.toString()}`
      );
      setAnalytics(res);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load analytics.');
    } finally {
      setLoadingAnalytics(false);
    }
  }, [activeBusiness, filters, datasetVersion, notify]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics]);

  const handleSignOut = async () => {
    setSessionToken(null);
    await firebaseSignOut(auth).catch(() => undefined);
    setUser(null);
    setBusinesses([]);
    setActiveBusinessId(null);
    setAnalytics(null);
    setCachedInsights(null);
    setActivePage('dashboard');
  };

  const handleLoadDemo = async () => {
    if (!activeBusiness) return;
    setLoadingDemo(true);
    try {
      await apiFetch(`/api/businesses/${activeBusiness.id}/datasets/load-demo`, {
        method: 'POST',
      });
      setCachedInsights(null);
      setFilters(DEFAULT_FILTERS);
      setDatasetVersion((v) => v + 1);
      notify('success', 'Sample Retail E-Commerce Dataset loaded in Demo Mode.');
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Failed to load demo dataset.');
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleDatasetChanged = () => {
    setCachedInsights(null);
    setFilters(DEFAULT_FILTERS);
    setDatasetVersion((v) => v + 1);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-[#0B1530] flex flex-col items-center justify-center text-white gap-3">
        <div className="w-11 h-11 rounded-xl bg-[#3B82F6] flex items-center justify-center">
          <BarChart3 className="w-5 h-5 text-white" />
        </div>
        <p className="font-display text-lg font-bold tracking-tight">SALESNOVA</p>
        <p className="text-xs text-slate-400">Loading workspace...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        onAuthenticated={(u, bizList) => {
          setUser(u);
          setBusinesses(bizList);
          setActiveBusinessId(bizList[0]?.id ?? null);
          setActivePage('dashboard');
        }}
      />
    );
  }

  if (!activeBusiness) {
    return (
      <BusinessSetupScreen
        user={user}
        onCreated={(biz, openUpload) => {
          setBusinesses([biz]);
          setActiveBusinessId(biz.id);
          setDatasetVersion((v) => v + 1);
          setActivePage(openUpload ? 'data-management' : 'dashboard');
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  const hasData = Boolean(analytics?.hasData);
  const activeDataset = analytics?.dataset ?? null;

  const renderPageContent = () => {
    // Pages that always render even without an active dataset
    if (activePage === 'data-management') {
      return (
        <DataManagementPage
          businessId={activeBusiness.id}
          activeDatasetId={activeDataset?.id ?? activeBusiness.activeDatasetId}
          onDatasetChanged={handleDatasetChanged}
          onNotify={notify}
          onOpenCleaning={() => setActivePage('data-cleaning')}
        />
      );
    }

    if (activePage === 'business-settings') {
      return (
        <BusinessSettingsPage
          business={activeBusiness}
          businesses={businesses}
          onUpdated={(updated) => {
            setBusinesses((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
          }}
          onCreatedBusiness={(created) => {
            setBusinesses((prev) => [created, ...prev]);
            setActiveBusinessId(created.id);
            setCachedInsights(null);
            setFilters(DEFAULT_FILTERS);
            setDatasetVersion((v) => v + 1);
          }}
          onSelectBusiness={(id) => {
            setActiveBusinessId(id);
            setCachedInsights(null);
            setFilters(DEFAULT_FILTERS);
            setDatasetVersion((v) => v + 1);
          }}
          onNotify={notify}
        />
      );
    }

    if (activePage === 'user-profile') {
      return (
        <UserProfilePage
          user={user}
          onUserUpdated={setUser}
          onSignOut={handleSignOut}
          onNotify={notify}
        />
      );
    }

    if (loadingAnalytics && !analytics) {
      return (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          Computing real-time business analytics...
        </div>
      );
    }

    if (!hasData || !analytics) {
      return (
        <EmptyDataState
          onUploadClick={() => setActivePage('data-management')}
          onLoadDemo={handleLoadDemo}
          loadingDemo={loadingDemo}
        />
      );
    }

    if (activePage === 'dashboard') {
      return (
        <DashboardPage
          analytics={analytics}
          currency={activeBusiness.currency}
          targetMarginPct={activeBusiness.targetMarginPct}
          onNavigate={setActivePage}
        />
      );
    }

    if (activePage === 'sales-analytics') {
      return <SalesAnalyticsPage analytics={analytics} currency={activeBusiness.currency} />;
    }

    if (activePage === 'revenue-analysis') {
      return <RevenueAnalysisPage analytics={analytics} currency={activeBusiness.currency} />;
    }

    if (activePage === 'product-performance') {
      return <ProductPerformancePage analytics={analytics} currency={activeBusiness.currency} />;
    }

    if (activePage === 'category-analysis') {
      return <CategoryAnalysisPage analytics={analytics} currency={activeBusiness.currency} />;
    }

    if (activePage === 'customer-analytics') {
      return <CustomerAnalyticsPage analytics={analytics} currency={activeBusiness.currency} />;
    }

    if (activePage === 'regional-analytics') {
      return <RegionalAnalyticsPage analytics={analytics} currency={activeBusiness.currency} />;
    }

    if (activePage === 'orders-transactions') {
      return (
        <OrdersTransactionsPage
          businessId={activeBusiness.id}
          currency={activeBusiness.currency}
          regions={analytics.filterOptions.regions}
          datasetVersion={datasetVersion}
        />
      );
    }

    if (activePage === 'data-cleaning') {
      return (
        <DataCleaningPage
          businessId={activeBusiness.id}
          activeDataset={activeDataset}
          onCleaned={handleDatasetChanged}
          onNotify={notify}
        />
      );
    }

    if (activePage === 'ai-insights') {
      return (
        <AiInsightsPage
          businessId={activeBusiness.id}
          filters={filters}
          cachedInsights={cachedInsights}
          onInsightsGenerated={setCachedInsights}
          onNotify={notify}
        />
      );
    }

    if (activePage === 'sql-analytics') {
      return <SqlAnalyticsPage businessId={activeBusiness.id} hasData={hasData} />;
    }

    if (activePage === 'reports-exports') {
      return (
        <ReportsExportsPage
          business={activeBusiness}
          analytics={analytics}
          filters={filters}
          aiInsights={cachedInsights}
          onNavigateAi={() => setActivePage('ai-insights')}
          onNotify={notify}
        />
      );
    }

    return null;
  };

  return (
    <Layout
      activePage={activePage}
      onNavigate={setActivePage}
      user={user}
      businesses={businesses}
      activeBusiness={activeBusiness}
      onSelectBusiness={(id) => {
        setActiveBusinessId(id);
        setCachedInsights(null);
        setFilters(DEFAULT_FILTERS);
        setDatasetVersion((v) => v + 1);
      }}
      activeDataset={activeDataset}
      onSignOut={handleSignOut}
      toast={toast}
      onDismissToast={() => setToast(null)}
    >
      <div className="space-y-6">
        {hasData && analytics && FILTERABLE_PAGES.has(activePage) && (
          <FilterBar
            filters={filters}
            onChange={setFilters}
            options={analytics.filterOptions}
            loading={loadingAnalytics}
          />
        )}
        {renderPageContent()}
      </div>
    </Layout>
  );
}
