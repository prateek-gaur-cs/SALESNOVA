import React from 'react';
import { Calendar, RotateCcw } from 'lucide-react';
import type { AnalyticsFilters } from '../types/salesnova';

interface FilterBarProps {
  filters: AnalyticsFilters;
  onChange: (next: AnalyticsFilters) => void;
  options: {
    categories: string[];
    regions: string[];
    products: string[];
  };
  loading?: boolean;
}

const DATE_PRESETS: Array<{ id: AnalyticsFilters['datePreset']; label: string }> = [
  { id: 'all', label: 'All Time' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7d' },
  { id: '30d', label: 'Last 30d' },
  { id: '90d', label: 'Last 90d' },
  { id: 'this_month', label: 'This Month' },
  { id: 'this_year', label: 'This Year' },
  { id: 'custom', label: 'Custom' },
];

export const FilterBar: React.FC<FilterBarProps> = ({ filters, onChange, options, loading }) => {
  const hasActiveFilters =
    filters.datePreset !== 'all' ||
    filters.category !== 'all' ||
    filters.region !== 'all' ||
    filters.product !== 'all';

  return (
    <div className="bg-white rounded-xl border border-slate-200/90 p-4 space-y-3">
      {/* Row 1: Date Range Presets */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-[#F4F7FC] rounded-lg border border-slate-200/70 overflow-x-auto max-w-full">
          {DATE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onChange({ ...filters, datePreset: p.id })}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                filters.datePreset === p.id
                  ? 'bg-[#0B1530] text-white shadow-xs'
                  : 'text-slate-600 hover:text-[#0B1530]'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          {loading && <span className="text-xs text-slate-400">Updating metrics...</span>}
          {hasActiveFilters && (
            <button
              type="button"
              onClick={() =>
                onChange({
                  datePreset: 'all',
                  startDate: '',
                  endDate: '',
                  category: 'all',
                  region: 'all',
                  product: 'all',
                })
              }
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-[#0B1530] border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Row 2: Custom Dates & Dimension Dropdowns */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3 pt-2 border-t border-slate-100">
        {filters.datePreset === 'custom' && (
          <div className="sm:col-span-2 flex items-center gap-2">
            <div className="relative flex-1">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={filters.startDate}
                onChange={(e) => onChange({ ...filters, startDate: e.target.value })}
                aria-label="Start date"
                className="w-full pl-8 pr-2.5 py-2 text-xs font-mono rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
            <span className="text-xs text-slate-400">to</span>
            <div className="relative flex-1">
              <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => onChange({ ...filters, endDate: e.target.value })}
                aria-label="End date"
                className="w-full pl-8 pr-2.5 py-2 text-xs font-mono rounded-lg border border-slate-300 bg-white focus:outline-none focus:border-[#3B82F6]"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Category</label>
          <select
            value={filters.category}
            onChange={(e) => onChange({ ...filters, category: e.target.value })}
            className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-[#0B1530] focus:outline-none focus:border-[#3B82F6]"
          >
            <option value="all">All Categories</option>
            {options.categories.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Region</label>
          <select
            value={filters.region}
            onChange={(e) => onChange({ ...filters, region: e.target.value })}
            className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-[#0B1530] focus:outline-none focus:border-[#3B82F6]"
          >
            <option value="all">All Regions</option>
            {options.regions.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Product</label>
          <select
            value={filters.product}
            onChange={(e) => onChange({ ...filters, product: e.target.value })}
            className="w-full px-3 py-2 text-xs font-medium rounded-lg border border-slate-300 bg-white text-[#0B1530] focus:outline-none focus:border-[#3B82F6]"
          >
            <option value="all">All Products</option>
            {options.products.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
};
