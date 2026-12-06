import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, ArrowUpDown, Search, TrendingDown, TrendingUp } from 'lucide-react';
import { formatCurrency, formatNumber, formatPercent } from '../lib/format';
import type { AnalyticsResponse } from '../types/salesnova';

const PALETTE = ['#0B1530', '#244A7C', '#3B82F6', '#60A5FA', '#16A34A', '#F59E0B'];

interface SharedPageProps {
  analytics: AnalyticsResponse;
  currency: string;
}

// ============================================================================
// 2. SALES ANALYTICS PAGE
// ============================================================================
export const SalesAnalyticsPage: React.FC<SharedPageProps> = ({ analytics, currency }) => {
  const [granularity, setGranularity] = useState<'monthly' | 'daily' | 'yearly'>('monthly');
  const { kpis, monthlyTrend, dailyTrend, yearlySummary, pythonMetrics } = analytics;

  const activeSeries =
    granularity === 'daily'
      ? dailyTrend.map((d) => ({ period: d.date, revenue: d.revenue, profit: d.profit, orders: d.orders }))
      : granularity === 'yearly'
        ? yearlySummary.map((y) => ({ period: y.year, revenue: y.revenue, profit: y.profit, orders: y.orders }))
        : monthlyTrend.map((m) => ({ period: m.month, revenue: m.revenue, profit: m.profit, orders: m.orders }));

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Total Sales Revenue</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0B1530]">
            {formatCurrency(kpis.totalRevenue, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            MoM Growth: <span className="font-mono font-semibold">{formatPercent(kpis.revenueGrowthPct, true)}</span>
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Order Volume</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0B1530]">
            {formatNumber(kpis.totalOrders)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {formatNumber(kpis.totalUnitsSold)} units across orders
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Median / P90 Order Value</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0B1530]">
            {pythonMetrics
              ? formatCurrency(pythonMetrics.medianOrderValue, currency)
              : formatCurrency(kpis.averageOrderValue, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            P90 top decile:{' '}
            <span className="font-mono font-semibold">
              {pythonMetrics ? formatCurrency(pythonMetrics.p90OrderValue, currency) : '—'}
            </span>
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Sales Volatility (Std Dev)</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0B1530]">
            {pythonMetrics ? formatCurrency(pythonMetrics.revenueStdDev, currency) : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500 truncate">
            {pythonMetrics?.engine || 'Python Statistical Engine'}
          </p>
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200/90 p-5">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-base font-bold text-[#0B1530]">
              Sales & Order Velocity
            </h2>
            <p className="text-xs text-slate-500">
              Switch between Daily, Monthly, and Yearly sales aggregations
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F4F7FC] rounded-lg border border-slate-200/70">
            {(['daily', 'monthly', 'yearly'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  granularity === g ? 'bg-[#0B1530] text-white' : 'text-slate-600 hover:text-[#0B1530]'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
        <div className="h-[320px]">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={activeSeries} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
              <XAxis dataKey="period" tick={{ fontSize: 11, fill: '#64748B' }} />
              <YAxis
                yAxisId="left"
                tick={{ fontSize: 11, fill: '#64748B' }}
                tickFormatter={(v) => formatCurrency(v, currency, true)}
                width={68}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                tick={{ fontSize: 11, fill: '#64748B' }}
                width={44}
              />
              <Tooltip
                formatter={(v, name) => [
                  String(name) === 'Orders'
                    ? formatNumber(Number(v ?? 0))
                    : formatCurrency(Number(v ?? 0), currency),
                  String(name ?? ''),
                ]}
                contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
              />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar yAxisId="left" dataKey="revenue" name="Revenue" fill="#244A7C" radius={[4, 4, 0, 0]} />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="orders"
                name="Orders"
                stroke="#3B82F6"
                strokeWidth={2.2}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="font-display text-sm font-bold text-[#0B1530]">Monthly Performance Ledger</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 font-semibold">Month</th>
                <th className="px-4 py-3 font-semibold text-right">Orders</th>
                <th className="px-4 py-3 font-semibold text-right">Units Sold</th>
                <th className="px-4 py-3 font-semibold text-right">Revenue</th>
                <th className="px-4 py-3 font-semibold text-right">Profit</th>
                <th className="px-4 py-3 font-semibold text-right">Margin</th>
                <th className="px-5 py-3 font-semibold text-right">Avg Discount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthlyTrend.map((m) => (
                <tr key={m.month} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-mono font-medium text-[#0B1530]">{m.month}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-right">{formatNumber(m.orders)}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-right">{formatNumber(m.units)}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-right font-semibold text-[#0B1530]">
                    {formatCurrency(m.revenue, currency)}
                  </td>
                  <td
                    className={`px-4 py-3 font-mono tabular-nums text-right font-semibold ${
                      m.profit < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                    }`}
                  >
                    {formatCurrency(m.profit, currency)}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-right">{m.marginPct}%</td>
                  <td className="px-5 py-3 font-mono tabular-nums text-right text-slate-600">
                    {m.avgDiscountPct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

// ============================================================================
// 3. REVENUE & PROFITABILITY ANALYSIS PAGE
// ============================================================================
export const RevenueAnalysisPage: React.FC<SharedPageProps> = ({ analytics, currency }) => {
  const { kpis, discountBands, categoryBreakdown, productPerformance, monthlyTrend, pythonMetrics } =
    analytics;
  const lossProducts = productPerformance.filter((p) => p.profit < 0).sort((a, b) => a.profit - b.profit);

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Net Profit</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0B1530]">
            {formatCurrency(kpis.totalProfit, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Margin: <span className="font-mono font-semibold text-[#16A34A]">{kpis.averageProfitMargin}%</span>
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Estimated Discount Cost</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0B1530]">
            {formatCurrency(kpis.totalDiscountValue, currency)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Average discount rate: <span className="font-mono font-semibold">{kpis.avgDiscountPct}%</span>
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Discount–Margin Correlation</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0B1530]">
            {pythonMetrics?.discountProfitCorrelation !== null &&
            pythonMetrics?.discountProfitCorrelation !== undefined
              ? pythonMetrics.discountProfitCorrelation.toFixed(3)
              : '—'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {pythonMetrics?.discountProfitCorrelation && pythonMetrics.discountProfitCorrelation < -0.3
              ? 'Strong negative margin impact'
              : 'Pearson r (Python)'}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Loss-Making SKUs</p>
          <p
            className={`mt-2 font-mono tabular-nums text-2xl font-bold ${
              lossProducts.length > 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
            }`}
          >
            {lossProducts.length}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {lossProducts.length > 0 ? 'Require pricing or discount audit' : 'All active SKUs profitable'}
          </p>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <h2 className="font-display text-base font-bold text-[#0B1530]">
            Discount Band Margin Analysis
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            How promotional discounting affects realized profit margin
          </p>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={discountBands} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="band" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis
                  yAxisId="left"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => formatCurrency(v, currency, true)}
                  width={68}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => `${v}%`}
                  width={44}
                />
                <Tooltip
                  formatter={(v, name) => [
                    String(name) === 'Margin %'
                      ? `${Number(v ?? 0)}%`
                      : formatCurrency(Number(v ?? 0), currency),
                    String(name ?? ''),
                  ]}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar yAxisId="left" dataKey="revenue" name="Revenue" fill="#244A7C" radius={[4, 4, 0, 0]} />
                <Bar yAxisId="left" dataKey="profit" name="Profit" fill="#16A34A" radius={[4, 4, 0, 0]} />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="marginPct"
                  name="Margin %"
                  stroke="#DC2626"
                  strokeWidth={2.2}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <h2 className="font-display text-base font-bold text-[#0B1530]">
            Profit Margin Trend by Month
          </h2>
          <p className="text-xs text-slate-500 mb-4">Net profit percentage across reporting periods</p>
          <div className="h-[270px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyTrend} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => `${v}%`}
                  width={46}
                />
                <Tooltip
                  formatter={(v) => [`${Number(v ?? 0)}%`, 'Profit Margin']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="marginPct"
                  stroke="#244A7C"
                  fill="#3B82F6"
                  fillOpacity={0.14}
                  strokeWidth={2.2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Loss-Making SKUs & Category Profitability */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="font-display text-sm font-bold text-[#0B1530]">
                Loss-Making & Margin Leakage Products
              </h3>
              <p className="text-xs text-slate-500">SKUs generating negative net profit</p>
            </div>
            <AlertTriangle className="w-4 h-4 text-[#DC2626]" />
          </div>
          {lossProducts.length === 0 ? (
            <div className="p-6 text-xs text-slate-500">
              No loss-making products detected in the selected filter range.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Product</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Avg Disc</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Revenue</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Net Loss</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lossProducts.map((p) => (
                    <tr key={p.sku + p.productName} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5">
                        <p className="font-medium text-[#0B1530]">{p.productName}</p>
                        <p className="text-[11px] text-slate-400">
                          {p.category} · {p.sku}
                        </p>
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-right text-[#D97706]">
                        {p.avgDiscountPct}%
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-right">
                        {formatCurrency(p.revenue, currency)}
                      </td>
                      <td className="px-4 py-2.5 font-mono tabular-nums text-right font-semibold text-[#DC2626]">
                        {formatCurrency(p.profit, currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h3 className="font-display text-sm font-bold text-[#0B1530]">
              Category Profitability Matrix
            </h3>
            <p className="text-xs text-slate-500">Revenue, profit, margin, and discounting by category</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Category</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Revenue</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Profit</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Margin</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Avg Disc</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {categoryBreakdown.map((c) => (
                  <tr key={c.category} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-medium text-[#0B1530]">{c.category}</td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-right">
                      {formatCurrency(c.revenue, currency)}
                    </td>
                    <td
                      className={`px-3 py-2.5 font-mono tabular-nums text-right font-semibold ${
                        c.profit < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                      }`}
                    >
                      {formatCurrency(c.profit, currency)}
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-right">{c.marginPct}%</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-right text-slate-500">
                      {c.avgDiscountPct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};

// ============================================================================
// 4. PRODUCT PERFORMANCE PAGE
// ============================================================================
export const ProductPerformancePage: React.FC<SharedPageProps> = ({ analytics, currency }) => {
  const [search, setSearch] = useState('');
  const [viewTab, setViewTab] = useState<'all' | 'top' | 'underperforming'>('all');
  const [sortField, setSortField] = useState<'revenue' | 'profit' | 'unitsSold' | 'marginPct'>('revenue');
  const [sortAsc, setSortAsc] = useState(false);

  const toggleSort = (field: typeof sortField) => {
    if (sortField === field) setSortAsc(!sortAsc);
    else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  const filteredProducts = useMemo(() => {
    let list = [...analytics.productPerformance];
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.productName.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q)
      );
    }
    if (viewTab === 'top') {
      list = list.filter((p) => p.status === 'Star' || p.status === 'Healthy');
    } else if (viewTab === 'underperforming') {
      list = list.filter((p) => p.status === 'Watch' || p.status === 'Loss-Making');
    }
    list.sort((a, b) => {
      const diff = a[sortField] - b[sortField];
      return sortAsc ? diff : -diff;
    });
    return list;
  }, [analytics.productPerformance, search, viewTab, sortField, sortAsc]);

  const bestSelling = [...analytics.productPerformance].sort((a, b) => b.unitsSold - a.unitsSold)[0];
  const mostProfitable = [...analytics.productPerformance].sort((a, b) => b.profit - a.profit)[0];
  const leastProfitable = [...analytics.productPerformance].sort((a, b) => a.profit - b.profit)[0];

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Best-Selling Volume</span>
            <TrendingUp className="w-4 h-4 text-[#16A34A]" />
          </div>
          <p className="mt-2 font-display text-base font-bold text-[#0B1530] truncate">
            {bestSelling?.productName || '—'}
          </p>
          <p className="mt-1 text-xs font-mono text-slate-500">
            {bestSelling ? `${formatNumber(bestSelling.unitsSold)} units · ${formatCurrency(bestSelling.revenue, currency)}` : '—'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Most Profitable SKU</span>
            <TrendingUp className="w-4 h-4 text-[#3B82F6]" />
          </div>
          <p className="mt-2 font-display text-base font-bold text-[#0B1530] truncate">
            {mostProfitable?.productName || '—'}
          </p>
          <p className="mt-1 text-xs font-mono text-[#16A34A] font-semibold">
            {mostProfitable
              ? `${formatCurrency(mostProfitable.profit, currency)} (${mostProfitable.marginPct}% margin)`
              : '—'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Lowest Profit / Opportunity</span>
            <TrendingDown className="w-4 h-4 text-[#DC2626]" />
          </div>
          <p className="mt-2 font-display text-base font-bold text-[#0B1530] truncate">
            {leastProfitable?.productName || '—'}
          </p>
          <p className="mt-1 text-xs font-mono text-[#DC2626] font-semibold">
            {leastProfitable
              ? `${formatCurrency(leastProfitable.profit, currency)} · Avg disc ${leastProfitable.avgDiscountPct}%`
              : '—'}
          </p>
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F4F7FC] rounded-lg border border-slate-200/70">
            <button
              type="button"
              onClick={() => setViewTab('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                viewTab === 'all' ? 'bg-[#0B1530] text-white' : 'text-slate-600 hover:text-[#0B1530]'
              }`}
            >
              All Products ({analytics.productPerformance.length})
            </button>
            <button
              type="button"
              onClick={() => setViewTab('top')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                viewTab === 'top' ? 'bg-[#0B1530] text-white' : 'text-slate-600 hover:text-[#0B1530]'
              }`}
            >
              Top Performers
            </button>
            <button
              type="button"
              onClick={() => setViewTab('underperforming')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                viewTab === 'underperforming'
                  ? 'bg-[#0B1530] text-white'
                  : 'text-slate-600 hover:text-[#0B1530]'
              }`}
            >
              Needs Attention
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search product, SKU, category..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-4 py-3 font-semibold w-10">#</th>
                <th className="px-4 py-3 font-semibold">Product & SKU</th>
                <th className="px-4 py-3 font-semibold">Category</th>
                <th className="px-3 py-3 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('unitsSold')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1530]"
                  >
                    Units <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-3 py-3 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('revenue')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1530]"
                  >
                    Revenue <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-3 py-3 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('profit')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1530]"
                  >
                    Profit <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-3 py-3 font-semibold text-right">
                  <button
                    type="button"
                    onClick={() => toggleSort('marginPct')}
                    className="inline-flex items-center gap-1 hover:text-[#0B1530]"
                  >
                    Margin <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="px-3 py-3 font-semibold text-right">Share</th>
                <th className="px-4 py-3 font-semibold text-right">Health</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.map((p, idx) => (
                <tr key={p.sku + p.productName} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-mono text-slate-400">{idx + 1}</td>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#0B1530]">{p.productName}</p>
                    <p className="text-[11px] font-mono text-slate-400">{p.sku}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">{p.category}</td>
                  <td className="px-3 py-3 font-mono tabular-nums text-right">
                    {formatNumber(p.unitsSold)}
                  </td>
                  <td className="px-3 py-3 font-mono tabular-nums text-right font-semibold text-[#0B1530]">
                    {formatCurrency(p.revenue, currency)}
                  </td>
                  <td
                    className={`px-3 py-3 font-mono tabular-nums text-right font-semibold ${
                      p.profit < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                    }`}
                  >
                    {formatCurrency(p.profit, currency)}
                  </td>
                  <td className="px-3 py-3 font-mono tabular-nums text-right">{p.marginPct}%</td>
                  <td className="px-3 py-3 font-mono tabular-nums text-right text-slate-500">
                    {p.revenueSharePct}%
                  </td>
                  <td className="px-4 py-3 text-right font-semibold">
                    <span
                      className={
                        p.status === 'Loss-Making'
                          ? 'text-[#DC2626]'
                          : p.status === 'Watch'
                            ? 'text-[#D97706]'
                            : p.status === 'Star'
                              ? 'text-[#16A34A]'
                              : 'text-[#244A7C]'
                      }
                    >
                      {p.status}
                    </span>
                  </td>
                </tr>
              ))}
              {filteredProducts.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-5 py-8 text-center text-slate-500">
                    No products match your search criteria.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

// ============================================================================
// 5. CATEGORY ANALYSIS PAGE
// ============================================================================
export const CategoryAnalysisPage: React.FC<SharedPageProps> = ({ analytics, currency }) => {
  const { categoryBreakdown } = analytics;

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <h2 className="font-display text-base font-bold text-[#0B1530]">
            Revenue vs. Profit by Category
          </h2>
          <p className="text-xs text-slate-500 mb-4">Side-by-side category performance comparison</p>
          <div className="h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryBreakdown} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => formatCurrency(v, currency, true)}
                  width={68}
                />
                <Tooltip
                  formatter={(v, name) => [formatCurrency(Number(v ?? 0), currency), String(name ?? '')]}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="revenue" name="Revenue" fill="#0B1530" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" name="Profit" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <h2 className="font-display text-base font-bold text-[#0B1530]">
            Category Margin vs. Discount Rate
          </h2>
          <p className="text-xs text-slate-500 mb-4">Compare profitability efficiency across lines</p>
          <div className="h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryBreakdown} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="category" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => `${v}%`}
                  width={46}
                />
                <Tooltip
                  formatter={(v, name) => [`${Number(v ?? 0)}%`, String(name ?? '')]}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="marginPct" name="Profit Margin %" fill="#16A34A" radius={[4, 4, 0, 0]} />
                <Bar dataKey="avgDiscountPct" name="Avg Discount %" fill="#F59E0B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="font-display text-sm font-bold text-[#0B1530]">Category Contribution Summary</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 font-semibold">Category</th>
                <th className="px-4 py-3 font-semibold">Sub-Categories</th>
                <th className="px-3 py-3 font-semibold text-right">Orders</th>
                <th className="px-3 py-3 font-semibold text-right">Units</th>
                <th className="px-4 py-3 font-semibold text-right">Revenue</th>
                <th className="px-4 py-3 font-semibold text-right">Rev Share</th>
                <th className="px-4 py-3 font-semibold text-right">Profit</th>
                <th className="px-5 py-3 font-semibold text-right">Margin</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categoryBreakdown.map((c) => (
                <tr key={c.category} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3 font-semibold text-[#0B1530]">{c.category}</td>
                  <td className="px-4 py-3 text-slate-500">
                    {c.subCategories.slice(0, 4).join(' · ') || 'General'}
                  </td>
                  <td className="px-3 py-3 font-mono tabular-nums text-right">{formatNumber(c.orders)}</td>
                  <td className="px-3 py-3 font-mono tabular-nums text-right">{formatNumber(c.units)}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-right font-semibold text-[#0B1530]">
                    {formatCurrency(c.revenue, currency)}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-right text-slate-600">
                    {c.revenueSharePct}%
                  </td>
                  <td
                    className={`px-4 py-3 font-mono tabular-nums text-right font-semibold ${
                      c.profit < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                    }`}
                  >
                    {formatCurrency(c.profit, currency)}
                  </td>
                  <td className="px-5 py-3 font-mono tabular-nums text-right">{c.marginPct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

// ============================================================================
// 6. CUSTOMER ANALYTICS PAGE
// ============================================================================
export const CustomerAnalyticsPage: React.FC<SharedPageProps> = ({ analytics, currency }) => {
  const { customerAnalytics } = analytics;
  const [search, setSearch] = useState('');

  if (!customerAnalytics.hasCustomerData) {
    return (
      <div className="bg-white rounded-xl border border-slate-200 p-8 text-center max-w-xl mx-auto">
        <h2 className="font-display text-lg font-bold text-[#0B1530]">
          Customer Identifiers Not Mapped in Active Dataset
        </h2>
        <p className="mt-2 text-sm text-slate-600">
          SALESNOVA never fabricates customer profiles. To view repeat buyer rates, lifetime
          spending, and RFM segments, upload a dataset containing Customer ID or Customer Name
          columns in the Data Management Center.
        </p>
      </div>
    );
  }

  const filteredCustomers = customerAnalytics.topCustomers.filter((c) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      c.customerName.toLowerCase().includes(q) ||
      c.customerCode.toLowerCase().includes(q) ||
      c.segment.toLowerCase().includes(q) ||
      c.rfmSegment.toLowerCase().includes(q)
    );
  });

  const repeatPct =
    customerAnalytics.totalCustomers > 0
      ? ((customerAnalytics.repeatCustomers / customerAnalytics.totalCustomers) * 100).toFixed(1)
      : '0.0';

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Total Customers</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0B1530]">
            {formatNumber(customerAnalytics.totalCustomers)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Repeat Customers</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#16A34A]">
            {formatNumber(customerAnalytics.repeatCustomers)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{repeatPct}% retention rate</p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Single-Order Buyers</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0B1530]">
            {formatNumber(customerAnalytics.newCustomers)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Avg Spend / Customer</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0B1530]">
            {formatCurrency(customerAnalytics.avgSpendPerCustomer, currency)}
          </p>
        </div>
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <p className="text-xs font-medium text-slate-500">Purchase Frequency</p>
          <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0B1530]">
            {customerAnalytics.avgPurchaseFrequency.toFixed(2)}×
          </p>
          <p className="mt-1 text-xs text-slate-500">Orders per customer</p>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/90 p-5">
          <h2 className="font-display text-base font-bold text-[#0B1530]">
            RFM Segment Revenue Breakdown
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Recency, Frequency, and Monetary cohort performance
          </p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={customerAnalytics.rfmSegments} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="segment" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => formatCurrency(v, currency, true)}
                  width={68}
                />
                <Tooltip
                  formatter={(v) => [formatCurrency(Number(v ?? 0), currency), 'Segment Revenue']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Bar dataKey="revenue" radius={[4, 4, 0, 0]}>
                  {customerAnalytics.rfmSegments.map((_, i) => (
                    <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/90 p-5">
          <h2 className="font-display text-base font-bold text-[#0B1530]">RFM Cohort Summary</h2>
          <p className="text-xs text-slate-500 mb-4">Customer counts and average order frequency</p>
          <div className="divide-y divide-slate-100 text-xs">
            {customerAnalytics.rfmSegments.map((s) => (
              <div key={s.segment} className="py-3 flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#0B1530]">{s.segment}</p>
                  <p className="text-[11px] text-slate-500">
                    {s.customerCount} customers · {s.avgFrequency}× avg orders
                  </p>
                </div>
                <span className="font-mono tabular-nums font-semibold text-[#0B1530]">
                  {formatCurrency(s.revenue, currency)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <h3 className="font-display text-sm font-bold text-[#0B1530]">Top Customers by Lifetime Value</h3>
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer or RFM..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
            />
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
              <tr>
                <th className="px-5 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Segment · Region</th>
                <th className="px-3 py-3 font-semibold text-right">Orders</th>
                <th className="px-4 py-3 font-semibold text-right">Lifetime Spend</th>
                <th className="px-4 py-3 font-semibold text-right">Avg Order</th>
                <th className="px-4 py-3 font-semibold text-right">Last Order</th>
                <th className="px-5 py-3 font-semibold text-right">RFM Cohort</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCustomers.map((c) => (
                <tr key={c.customerCode} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3">
                    <p className="font-semibold text-[#0B1530]">{c.customerName}</p>
                    <p className="text-[11px] font-mono text-slate-400">{c.customerCode}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-600">
                    {c.segment} · {c.region}
                  </td>
                  <td className="px-3 py-3 font-mono tabular-nums text-right">{c.orders}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-right font-semibold text-[#0B1530]">
                    {formatCurrency(c.totalSpend, currency)}
                  </td>
                  <td className="px-4 py-3 font-mono tabular-nums text-right">
                    {formatCurrency(c.avgOrderValue, currency)}
                  </td>
                  <td className="px-4 py-3 font-mono text-right text-slate-500">{c.lastOrderDate}</td>
                  <td className="px-5 py-3 text-right font-semibold text-[#244A7C]">{c.rfmSegment}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};

// ============================================================================
// 7. REGIONAL ANALYTICS PAGE
// ============================================================================
export const RegionalAnalyticsPage: React.FC<SharedPageProps> = ({ analytics, currency }) => {
  const { regionBreakdown, stateBreakdown, cityBreakdown } = analytics;

  return (
    <div className="space-y-6">
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {regionBreakdown.slice(0, 4).map((r) => (
          <div key={r.region} className="bg-white rounded-xl border border-slate-200/90 p-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold text-[#0B1530]">{r.region}</span>
              <span className="font-mono">{r.revenueSharePct}% share</span>
            </div>
            <p className="mt-2 font-mono tabular-nums text-2xl font-bold text-[#0B1530]">
              {formatCurrency(r.revenue, currency)}
            </p>
            <p className="mt-1.5 text-xs text-slate-500">
              Profit:{' '}
              <span className="font-mono font-semibold text-[#16A34A]">
                {formatCurrency(r.profit, currency)}
              </span>{' '}
              · {r.marginPct}% margin
            </p>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <h2 className="font-display text-base font-bold text-[#0B1530]">
            Regional Sales & Profit Comparison
          </h2>
          <p className="text-xs text-slate-500 mb-4">Revenue contribution and profitability across territories</p>
          <div className="h-[280px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={regionBreakdown} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="region" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => formatCurrency(v, currency, true)}
                  width={68}
                />
                <Tooltip
                  formatter={(v, name) => [formatCurrency(Number(v ?? 0), currency), String(name ?? '')]}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="revenue" name="Revenue" fill="#14264B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" name="Profit" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <h2 className="font-display text-base font-bold text-[#0B1530]">State-Level Revenue Ranking</h2>
          <p className="text-xs text-slate-500 mb-4">Top states by realized sales volume</p>
          {stateBreakdown.length === 0 ? (
            <p className="text-xs text-slate-500 py-10 text-center">
              State location data is not mapped in the active dataset.
            </p>
          ) : (
            <div className="h-[280px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={stateBreakdown.slice(0, 10)}
                  layout="vertical"
                  margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis
                    type="number"
                    tick={{ fontSize: 11, fill: '#64748B' }}
                    tickFormatter={(v) => formatCurrency(v, currency, true)}
                  />
                  <YAxis type="category" dataKey="state" tick={{ fontSize: 11, fill: '#334155' }} width={96} />
                  <Tooltip
                    formatter={(v) => [formatCurrency(Number(v ?? 0), currency), 'Revenue']}
                    contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                  />
                  <Bar dataKey="revenue" fill="#244A7C" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      <section className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h3 className="font-display text-sm font-bold text-[#0B1530]">Top Cities Performance</h3>
        </div>
        {cityBreakdown.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            City-level location columns are not mapped in the active dataset.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="px-5 py-3 font-semibold">City</th>
                  <th className="px-4 py-3 font-semibold">State · Region</th>
                  <th className="px-3 py-3 font-semibold text-right">Orders</th>
                  <th className="px-4 py-3 font-semibold text-right">Revenue</th>
                  <th className="px-4 py-3 font-semibold text-right">Profit</th>
                  <th className="px-5 py-3 font-semibold text-right">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {cityBreakdown.map((ci) => (
                  <tr key={`${ci.city}-${ci.state}`} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3 font-semibold text-[#0B1530]">{ci.city}</td>
                    <td className="px-4 py-3 text-slate-500">
                      {ci.state} · {ci.region}
                    </td>
                    <td className="px-3 py-3 font-mono tabular-nums text-right">
                      {formatNumber(ci.orders)}
                    </td>
                    <td className="px-4 py-3 font-mono tabular-nums text-right font-semibold text-[#0B1530]">
                      {formatCurrency(ci.revenue, currency)}
                    </td>
                    <td
                      className={`px-4 py-3 font-mono tabular-nums text-right font-semibold ${
                        ci.profit < 0 ? 'text-[#DC2626]' : 'text-[#16A34A]'
                      }`}
                    >
                      {formatCurrency(ci.profit, currency)}
                    </td>
                    <td className="px-5 py-3 font-mono tabular-nums text-right">{ci.marginPct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
