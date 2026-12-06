import React, { useState } from 'react';
import { Download, FileSpreadsheet, FileText, Sparkles } from 'lucide-react';
import {
  exportReportCsv,
  exportReportPdf,
  exportReportXlsx,
  formatCurrency,
  formatNumber,
  type ReportTypeId,
} from '../lib/format';
import type {
  AiInsightStructured,
  AnalyticsFilters,
  AnalyticsResponse,
  BusinessProfile,
} from '../types/salesnova';

const REPORT_TYPES: Array<{ id: ReportTypeId; title: string; description: string }> = [
  {
    id: 'executive',
    title: 'Executive Summary Report',
    description: 'High-level business KPIs, monthly trajectory, key analytical findings, and strategic recommendations.',
  },
  {
    id: 'sales',
    title: 'Sales Performance Report',
    description: 'Monthly order velocity, units sold, sales totals, and month-over-month trends.',
  },
  {
    id: 'revenue',
    title: 'Revenue Analysis Report',
    description: 'Revenue realization across months, categories, and top product drivers.',
  },
  {
    id: 'profitability',
    title: 'Profitability & Discount Report',
    description: 'Discount band margin breakdown, profit leakage diagnostics, and pricing recommendations.',
  },
  {
    id: 'products',
    title: 'Product Performance Report',
    description: 'Full SKU ranking with units sold, revenue, net profit, margin %, and health status.',
  },
  {
    id: 'customers',
    title: 'Customer & RFM Report',
    description: 'Top customer lifetime spend, order frequency, average order value, and RFM segments.',
  },
  {
    id: 'regional',
    title: 'Regional Performance Report',
    description: 'Territory revenue share, regional profit margins, order volume, and customer density.',
  },
  {
    id: 'ai_insights',
    title: 'AI Business Insight Report',
    description: 'Gemini AI executive commentary, verified metric findings, risk alerts, and action roadmap.',
  },
];

interface ReportsExportsPageProps {
  business: BusinessProfile;
  analytics: AnalyticsResponse;
  filters: AnalyticsFilters;
  aiInsights: AiInsightStructured | null;
  onNavigateAi: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const ReportsExportsPage: React.FC<ReportsExportsPageProps> = ({
  business,
  analytics,
  filters,
  aiInsights,
  onNavigateAi,
  onNotify,
}) => {
  const [selectedType, setSelectedType] = useState<ReportTypeId>('executive');

  const activeDef = REPORT_TYPES.find((r) => r.id === selectedType) ?? REPORT_TYPES[0];
  const periodLabel =
    filters.datePreset === 'all'
      ? analytics.dateBounds.minDate && analytics.dateBounds.maxDate
        ? `${analytics.dateBounds.minDate} to ${analytics.dateBounds.maxDate}`
        : 'All Available Dates'
      : filters.datePreset === 'custom'
        ? `${filters.startDate || 'Start'} to ${filters.endDate || 'End'}`
        : filters.datePreset.replace('_', ' ');

  const buildPayload = () => ({
    reportType: selectedType,
    reportTitle: activeDef.title,
    business,
    periodLabel,
    analytics,
    aiInsights,
  });

  const handleExport = async (fmt: 'csv' | 'xlsx' | 'pdf') => {
    try {
      const payload = buildPayload();
      if (fmt === 'csv') exportReportCsv(payload);
      else if (fmt === 'xlsx') await exportReportXlsx(payload);
      else exportReportPdf(payload);
      onNotify('success', `Exported "${activeDef.title}" as ${fmt.toUpperCase()}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Report export failed.');
    }
  };

  const k = analytics.kpis;
  const cur = business.currency;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Report Type Selector */}
      <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100">
          <h2 className="font-display text-base font-bold text-[#0B1530]">Select Report Template</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            All exports contain verified numbers calculated from your active dataset
          </p>
        </div>
        <div className="divide-y divide-slate-100">
          {REPORT_TYPES.map((rep) => {
            const isSelected = rep.id === selectedType;
            return (
              <button
                key={rep.id}
                type="button"
                onClick={() => setSelectedType(rep.id)}
                className={`w-full text-left p-4 transition-colors ${
                  isSelected ? 'bg-[#0B1530] text-white' : 'hover:bg-slate-50 text-[#0B1530]'
                }`}
              >
                <p className="text-xs font-bold">{rep.title}</p>
                <p className={`mt-1 text-[11px] leading-relaxed ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                  {rep.description}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live Preview & Export Actions */}
      <div className="lg:col-span-7 space-y-5">
        <div className="bg-white rounded-xl border border-slate-200/90 p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-100">
            <div>
              <p className="text-xs font-semibold text-[#244A7C]">Report Preview</p>
              <h3 className="font-display text-xl font-bold text-[#0B1530] mt-0.5">
                {activeDef.title}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {business.name} · Period: {periodLabel} · Dataset: {analytics.dataset?.name || '—'}
              </p>
            </div>
          </div>

          {selectedType === 'ai_insights' && !aiInsights && (
            <div className="p-4 rounded-lg bg-[#F4F7FC] border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2 text-slate-700">
                <Sparkles className="w-4 h-4 text-[#3B82F6]" />
                <span>Generate an AI Executive Briefing first to include Gemini commentary in this report.</span>
              </div>
              <button
                type="button"
                onClick={onNavigateAi}
                className="font-semibold text-[#244A7C] hover:text-[#0B1530] underline"
              >
                Go to AI Insights
              </button>
            </div>
          )}

          {/* KPI Summary Included in Export */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-lg bg-[#F4F7FC] border border-slate-200/70">
              <p className="text-[11px] text-slate-500">Total Revenue</p>
              <p className="font-mono font-bold text-sm text-[#0B1530] mt-1">
                {formatCurrency(k.totalRevenue, cur)}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#F4F7FC] border border-slate-200/70">
              <p className="text-[11px] text-slate-500">Net Profit</p>
              <p className="font-mono font-bold text-sm text-[#16A34A] mt-1">
                {formatCurrency(k.totalProfit, cur)}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#F4F7FC] border border-slate-200/70">
              <p className="text-[11px] text-slate-500">Profit Margin</p>
              <p className="font-mono font-bold text-sm text-[#0B1530] mt-1">
                {k.averageProfitMargin}%
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#F4F7FC] border border-slate-200/70">
              <p className="text-[11px] text-slate-500">Total Orders</p>
              <p className="font-mono font-bold text-sm text-[#0B1530] mt-1">
                {formatNumber(k.totalOrders)}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#F4F7FC] border border-slate-200/70">
              <p className="text-[11px] text-slate-500">Average Order Value</p>
              <p className="font-mono font-bold text-sm text-[#0B1530] mt-1">
                {formatCurrency(k.averageOrderValue, cur)}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[#F4F7FC] border border-slate-200/70">
              <p className="text-[11px] text-slate-500">Units Sold</p>
              <p className="font-mono font-bold text-sm text-[#0B1530] mt-1">
                {formatNumber(k.totalUnitsSold)}
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-600 space-y-1.5">
            <p className="font-semibold text-[#0B1530]">Included Report Sections:</p>
            <p>
              Business Profile & Reporting Period · Verified KPI Summary · Detailed Analytical Table
              · Automated Business Findings · Actionable Recommendations
              {aiInsights ? ' · Gemini AI Commentary' : ''}
            </p>
          </div>

          {/* Export Format Buttons */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => handleExport('pdf')}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B1530] text-white text-xs font-semibold hover:bg-[#14264B] transition-colors"
            >
              <FileText className="w-4 h-4" />
              <span>Export Executive PDF</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport('xlsx')}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 bg-white text-[#0B1530] text-xs font-semibold hover:bg-slate-50 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#16A34A]" />
              <span>Export Excel (.xlsx)</span>
            </button>
            <button
              type="button"
              onClick={() => handleExport('csv')}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 bg-white text-[#0B1530] text-xs font-semibold hover:bg-slate-50 transition-colors"
            >
              <Download className="w-4 h-4 text-[#244A7C]" />
              <span>Export CSV (.csv)</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
