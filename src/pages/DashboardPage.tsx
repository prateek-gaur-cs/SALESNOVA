import React from 'react';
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
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  DollarSign,
  Package,
  Percent,
  ShoppingBag,
  ShoppingCart,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { formatCurrency, formatNumber, formatPercent } from '../lib/format';
import type { AnalyticsResponse, NavPageId } from '../types/salesnova';

const CHART_PALETTE = ['#0B1530', '#244A7C', '#3B82F6', '#60A5FA', '#16A34A', '#F59E0B'];

interface DashboardPageProps {
  analytics: AnalyticsResponse;
  currency: string;
  targetMarginPct: number;
  onNavigate: (page: NavPageId) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  analytics,
  currency,
  targetMarginPct,
  onNavigate,
}) => {
  const { kpis, monthlyTrend, categoryBreakdown, regionBreakdown, productPerformance } = analytics;

  const top10Products = productPerformance.slice(0, 10).map((p) => ({
    ...p,
    shortName: p.productName.length > 22 ? `${p.productName.slice(0, 21)}…` : p.productName,
  }));

  const positiveProfitCategories = categoryBreakdown.filter((c) => c.profit > 0);

  const kpiCards = [
    {
      label: 'Total Revenue',
      value: formatCurrency(kpis.totalRevenue, currency),
      sub:
        kpis.revenueGrowthPct !== null
          ? `${formatPercent(kpis.revenueGrowthPct, true)} vs prior month`
          : `${formatNumber(kpis.totalOrders)} orders in period`,
      trend: kpis.revenueGrowthPct,
      icon: DollarSign,
    },
    {
      label: 'Total Profit',
      value: formatCurrency(kpis.totalProfit, currency),
      sub:
        kpis.profitGrowthPct !== null
          ? `${formatPercent(kpis.profitGrowthPct, true)} vs prior month`
          : `${formatPercent(kpis.averageProfitMargin)} net margin`,
      trend: kpis.profitGrowthPct,
      icon: Wallet,
    },
    {
      label: 'Total Orders',
      value: formatNumber(kpis.totalOrders),
      sub: `${formatNumber(kpis.totalUnitsSold)} total units fulfilled`,
      trend: null,
      icon: ShoppingBag,
    },
    {
      label: 'Total Units Sold',
      value: formatNumber(kpis.totalUnitsSold),
      sub:
        kpis.totalOrders > 0
          ? `${(kpis.totalUnitsSold / kpis.totalOrders).toFixed(1)} avg units / order`
          : 'No orders in range',
      trend: null,
      icon: Package,
    },
    {
      label: 'Total Customers',
      value: analytics.customerAnalytics.hasCustomerData ? formatNumber(kpis.totalCustomers) : '—',
      sub: analytics.customerAnalytics.hasCustomerData
        ? `${kpis.repeatCustomerRate}% repeat buyer rate`
        : 'Customer column not mapped',
      trend: null,
      icon: Users,
    },
    {
      label: 'Average Order Value',
      value: formatCurrency(kpis.averageOrderValue, currency),
      sub: analytics.pythonMetrics
        ? `Median ${formatCurrency(analytics.pythonMetrics.medianOrderValue, currency)}`
        : 'Revenue / total orders',
      trend: null,
      icon: ShoppingCart,
    },
    {
      label: 'Average Profit Margin',
      value: formatPercent(kpis.averageProfitMargin),
      sub:
        kpis.averageProfitMargin >= targetMarginPct
          ? `Above ${targetMarginPct}% business target`
          : `Below ${targetMarginPct}% business target`,
      trend: kpis.averageProfitMargin >= targetMarginPct ? 1 : -1,
      icon: Percent,
    },
    {
      label: 'Revenue Growth (MoM)',
      value: formatPercent(kpis.revenueGrowthPct, true),
      sub: `Avg discount ${formatPercent(kpis.avgDiscountPct)}`,
      trend: kpis.revenueGrowthPct,
      icon: TrendingUp,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 8 Executive KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const isPositive = card.trend !== null && card.trend > 0;
          const isNegative = card.trend !== null && card.trend < 0;
          return (
            <div
              key={card.label}
              className="bg-white rounded-xl border border-slate-200/90 p-5 hover:border-slate-300 transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <Icon className="w-4 h-4 text-[#244A7C]" />
              </div>
              <p className="mt-2.5 font-mono tabular-nums text-2xl font-bold text-[#0B1530] tracking-tight">
                {card.value}
              </p>
              <div className="mt-2 flex items-center gap-1 text-xs">
                {isPositive && <ArrowUpRight className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />}
                {isNegative && <ArrowDownRight className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />}
                <span
                  className={
                    isPositive
                      ? 'text-[#16A34A] font-medium'
                      : isNegative
                        ? 'text-[#DC2626] font-medium'
                        : 'text-slate-500'
                  }
                >
                  {card.sub}
                </span>
              </div>
            </div>
          );
        })}
      </section>

      {/* Row 1: Monthly Revenue Trend & Monthly Profit Trend */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0B1530]">
                Monthly Revenue Trend
              </h2>
              <p className="text-xs text-slate-500">Gross sales trajectory by month</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('sales-analytics')}
              className="text-xs font-semibold text-[#244A7C] hover:text-[#0B1530] whitespace-nowrap"
            >
              View Sales →
            </button>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3B82F6" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#3B82F6" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => formatCurrency(v, currency, true)}
                  width={68}
                />
                <Tooltip
                  formatter={(v) => [formatCurrency(Number(v ?? 0), currency), 'Revenue']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="#0B1530"
                  strokeWidth={2.2}
                  fill="url(#revGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0B1530]">
                Monthly Profit Trend
              </h2>
              <p className="text-xs text-slate-500">Net profit earned per month</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('revenue-analysis')}
              className="text-xs font-semibold text-[#244A7C] hover:text-[#0B1530] whitespace-nowrap"
            >
              Profitability →
            </button>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="profGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#16A34A" stopOpacity={0.2} />
                    <stop offset="95%" stopColor="#16A34A" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => formatCurrency(v, currency, true)}
                  width={68}
                />
                <Tooltip
                  formatter={(v) => [formatCurrency(Number(v ?? 0), currency), 'Profit']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  stroke="#16A34A"
                  strokeWidth={2.2}
                  fill="url(#profGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Row 2: Revenue vs Profit & Orders Over Time */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <div className="mb-4">
            <h2 className="font-display text-base font-bold text-[#0B1530]">
              Revenue vs. Profit Comparison
            </h2>
            <p className="text-xs text-slate-500">Monthly revenue compared against realized profit</p>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={monthlyTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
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
                <Bar dataKey="revenue" name="Revenue" fill="#244A7C" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profit" name="Profit" fill="#3B82F6" radius={[4, 4, 0, 0]} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0B1530]">Orders Over Time</h2>
              <p className="text-xs text-slate-500">Monthly order count and unit demand</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('orders-transactions')}
              className="text-xs font-semibold text-[#244A7C] hover:text-[#0B1530] whitespace-nowrap"
            >
              View Orders →
            </button>
          </div>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={monthlyTrend} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} width={46} />
                <Tooltip contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="orders"
                  name="Orders"
                  stroke="#0B1530"
                  strokeWidth={2.2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="units"
                  name="Units Sold"
                  stroke="#3B82F6"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Row 3: Sales by Category & Sales by Region */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0B1530]">Sales by Category</h2>
              <p className="text-xs text-slate-500">Revenue performance across product lines</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('category-analysis')}
              className="text-xs font-semibold text-[#244A7C] hover:text-[#0B1530] whitespace-nowrap"
            >
              Category Detail →
            </button>
          </div>
          <div className="h-[260px]">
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
                  formatter={(v) => [formatCurrency(Number(v ?? 0), currency), 'Revenue']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Bar dataKey="revenue" radius={[5, 5, 0, 0]}>
                  {categoryBreakdown.map((_, idx) => (
                    <Cell key={idx} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0B1530]">Sales by Region</h2>
              <p className="text-xs text-slate-500">Regional revenue and profit comparison</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('regional-analytics')}
              className="text-xs font-semibold text-[#244A7C] hover:text-[#0B1530] whitespace-nowrap"
            >
              Regional Map →
            </button>
          </div>
          <div className="h-[260px]">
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
                <Bar dataKey="profit" name="Profit" fill="#16A34A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Row 4: Top 10 Products & Profit Contribution */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/90 p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#0B1530]">
                Top 10 Products by Revenue
              </h2>
              <p className="text-xs text-slate-500">Highest revenue generating SKUs in selected period</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('product-performance')}
              className="text-xs font-semibold text-[#244A7C] hover:text-[#0B1530] whitespace-nowrap"
            >
              All Products →
            </button>
          </div>
          <div className="h-[310px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={top10Products}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fontSize: 11, fill: '#64748B' }}
                  tickFormatter={(v) => formatCurrency(v, currency, true)}
                />
                <YAxis
                  type="category"
                  dataKey="shortName"
                  tick={{ fontSize: 11, fill: '#334155' }}
                  width={150}
                />
                <Tooltip
                  formatter={(v) => [formatCurrency(Number(v ?? 0), currency), 'Revenue']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
                <Bar dataKey="revenue" fill="#244A7C" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/90 p-5 flex flex-col">
          <div className="mb-3">
            <h2 className="font-display text-base font-bold text-[#0B1530]">Profit Contribution</h2>
            <p className="text-xs text-slate-500">Share of positive net profit by category</p>
          </div>
          <div className="h-[200px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={positiveProfitCategories}
                  dataKey="profit"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={2}
                >
                  {positiveProfitCategories.map((_, idx) => (
                    <Cell key={idx} fill={CHART_PALETTE[idx % CHART_PALETTE.length]} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(v) => [formatCurrency(Number(v ?? 0), currency), 'Profit']}
                  contentStyle={{ borderRadius: 8, border: '1px solid #E2E8F0', fontSize: 12 }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-3 divide-y divide-slate-100 text-xs">
            {categoryBreakdown.slice(0, 5).map((cat, idx) => (
              <div key={cat.category} className="py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: CHART_PALETTE[idx % CHART_PALETTE.length] }}
                  />
                  <span className="font-medium text-[#0B1530] truncate">{cat.category}</span>
                </div>
                <div className="font-mono tabular-nums text-right shrink-0">
                  <span className="font-semibold text-[#0B1530]">
                    {formatCurrency(cat.profit, currency)}
                  </span>
                  <span className="text-slate-400 ml-2">{cat.marginPct}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
