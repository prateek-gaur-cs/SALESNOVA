import React, { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Download, Play, RefreshCw, ShieldCheck } from 'lucide-react';
import { apiDownloadFile, apiFetch } from '../lib/api';
import { formatNumber } from '../lib/format';
import type { DataQualityReport, DatasetSummary } from '../types/salesnova';

interface QualityResponse {
  dataset: DatasetSummary;
  qualityReport: DataQualityReport;
  rawPreview: Record<string, unknown>[];
  cleanedPreview: Record<string, unknown>[];
}

interface DataCleaningPageProps {
  businessId: number;
  activeDataset: DatasetSummary | null;
  onCleaned: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const DataCleaningPage: React.FC<DataCleaningPageProps> = ({
  businessId,
  activeDataset,
  onCleaned,
  onNotify,
}) => {
  const [data, setData] = useState<QualityResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [enabledActions, setEnabledActions] = useState<Record<string, boolean>>({});
  const [previewTab, setPreviewTab] = useState<'cleaned' | 'raw'>('cleaned');

  const loadQuality = useCallback(async () => {
    if (!activeDataset) return;
    setLoading(true);
    try {
      const res = await apiFetch<QualityResponse>(
        `/api/businesses/${businessId}/datasets/${activeDataset.id}/quality`
      );
      setData(res);
      const initial: Record<string, boolean> = {};
      for (const act of res.qualityReport.proposedActions) {
        const logged = res.dataset.cleaningLog?.find((l) => l.id === act.id);
        initial[act.id] = logged ? logged.enabled : act.enabled;
      }
      setEnabledActions(initial);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load quality diagnostics.');
    } finally {
      setLoading(false);
    }
  }, [businessId, activeDataset, onNotify]);

  useEffect(() => {
    loadQuality();
  }, [loadQuality]);

  if (!activeDataset) {
    return null;
  }

  const toggleAction = (id: string) => {
    setEnabledActions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleApplyCleaning = async () => {
    setApplying(true);
    try {
      const selected = Object.entries(enabledActions)
        .filter(([, on]) => on)
        .map(([k]) => k);
      const res = await apiFetch<{
        dataset: DatasetSummary;
        qualityReport: DataQualityReport;
        cleanedPreview: Record<string, unknown>[];
      }>(`/api/businesses/${businessId}/datasets/${activeDataset.id}/clean`, {
        method: 'POST',
        body: JSON.stringify({ enabledActions: selected }),
      });

      setData((prev) =>
        prev
          ? {
              ...prev,
              dataset: res.dataset,
              qualityReport: res.qualityReport,
              cleanedPreview: res.cleanedPreview,
            }
          : prev
      );
      onCleaned();
      onNotify(
        'success',
        `Python cleaning pipeline applied: ${res.dataset.validRowCount} cleaned records synced to SQL. Original raw dataset preserved.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to run cleaning pipeline.');
    } finally {
      setApplying(false);
    }
  };

  const handleDownload = async (format: 'csv' | 'xlsx') => {
    try {
      await apiDownloadFile(
        `/api/businesses/${businessId}/datasets/${activeDataset.id}/download-cleaned?format=${format}`,
        `${activeDataset.name}_cleaned.${format}`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to download cleaned data.');
    }
  };

  const qr = data?.qualityReport;
  const previewRows = previewTab === 'cleaned' ? data?.cleanedPreview || [] : data?.rawPreview || [];
  const previewCols = previewRows.length > 0 ? Object.keys(previewRows[0]) : [];

  return (
    <div className="space-y-6">
      {/* Header Summary Strip */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-bold text-[#0B1530]">
            Python Data Quality & Cleaning Pipeline
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Dataset: <strong className="text-[#0B1530]">{activeDataset.name}</strong> · Engine:{' '}
            <span className="font-mono">{qr?.engine || 'Python 3.11'}</span> · Original source rows
            stay unmodified
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleDownload('csv')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B1530] hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Cleaned CSV</span>
          </button>
          <button
            type="button"
            onClick={() => handleDownload('xlsx')}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B1530] hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Cleaned XLSX</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={loadQuality}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Re-Profile</span>
          </button>
        </div>
      </div>

      {/* Data Quality Metrics */}
      {qr && (
        <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
          <div className="bg-white rounded-xl border border-slate-200/90 p-4">
            <p className="text-[11px] font-medium text-slate-500">Total Raw Records</p>
            <p className="mt-1.5 font-mono tabular-nums text-xl font-bold text-[#0B1530]">
              {formatNumber(qr.totalRecords)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200/90 p-4">
            <p className="text-[11px] font-medium text-slate-500">Valid Records</p>
            <p className="mt-1.5 font-mono tabular-nums text-xl font-bold text-[#16A34A]">
              {formatNumber(qr.validRecords)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200/90 p-4">
            <p className="text-[11px] font-medium text-slate-500">Invalid Records</p>
            <p
              className={`mt-1.5 font-mono tabular-nums text-xl font-bold ${
                qr.invalidRecords > 0 ? 'text-[#DC2626]' : 'text-[#0B1530]'
              }`}
            >
              {formatNumber(qr.invalidRecords)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200/90 p-4">
            <p className="text-[11px] font-medium text-slate-500">Missing Values</p>
            <p
              className={`mt-1.5 font-mono tabular-nums text-xl font-bold ${
                qr.missingValues > 0 ? 'text-[#D97706]' : 'text-[#0B1530]'
              }`}
            >
              {formatNumber(qr.missingValues)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200/90 p-4">
            <p className="text-[11px] font-medium text-slate-500">Duplicate Records</p>
            <p
              className={`mt-1.5 font-mono tabular-nums text-xl font-bold ${
                qr.duplicateRecords > 0 ? 'text-[#DC2626]' : 'text-[#0B1530]'
              }`}
            >
              {formatNumber(qr.duplicateRecords)}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200/90 p-4">
            <p className="text-[11px] font-medium text-slate-500">Final Cleaned Rows</p>
            <p className="mt-1.5 font-mono tabular-nums text-xl font-bold text-[#3B82F6]">
              {formatNumber(data.dataset.validRowCount)}
            </p>
          </div>
        </section>
      )}

      {/* Interactive Cleaning Operations Review */}
      {qr && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200/90 p-5">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-display text-sm font-bold text-[#0B1530]">
                  Review Cleaning Operations
                </h3>
                <p className="text-xs text-slate-500">
                  Toggle individual Python rules before re-running against the preserved raw source
                </p>
              </div>
              <button
                type="button"
                disabled={applying}
                onClick={handleApplyCleaning}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1530] text-white text-xs font-semibold hover:bg-[#14264B] transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{applying ? 'Applying Rules...' : 'Apply Selected Cleaning'}</span>
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {qr.proposedActions.map((act) => {
                const checked = Boolean(enabledActions[act.id]);
                return (
                  <label
                    key={act.id}
                    className="py-3.5 flex items-start justify-between gap-4 cursor-pointer"
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleAction(act.id)}
                        className="mt-0.5 rounded border-slate-300"
                      />
                      <div>
                        <p className="text-xs font-semibold text-[#0B1530]">{act.type}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{act.description}</p>
                      </div>
                    </div>
                    <span
                      className={`font-mono text-xs font-semibold whitespace-nowrap shrink-0 ${
                        act.affectedCount > 0
                          ? act.severity === 'critical'
                            ? 'text-[#DC2626]'
                            : 'text-[#D97706]'
                          : 'text-slate-400'
                      }`}
                    >
                      {act.affectedCount} detected
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-2 text-xs text-[#16A34A]">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <span>
                Raw upload integrity protected · Completeness score: {qr.completenessScore}%
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200/90 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="font-display text-sm font-bold text-[#0B1530]">
                Column Health Diagnostics
              </h3>
              <p className="text-xs text-slate-500">Inferred data types, cardinality, and missingness</p>
            </div>
            <div className="max-h-[420px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200 sticky top-0">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Column</th>
                    <th className="px-3 py-2.5 font-semibold">Type</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Unique</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Missing</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {qr.columnStats.map((cs) => (
                    <tr key={cs.column} className="hover:bg-slate-50/70">
                      <td className="px-4 py-2.5 font-medium text-[#0B1530]">{cs.column}</td>
                      <td className="px-3 py-2.5 font-mono text-slate-500">{cs.inferredType}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-right">
                        {formatNumber(cs.uniqueCount)}
                      </td>
                      <td
                        className={`px-4 py-2.5 font-mono tabular-nums text-right ${
                          cs.missingCount > 0 ? 'text-[#D97706] font-semibold' : 'text-slate-400'
                        }`}
                      >
                        {cs.missingCount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      )}

      {/* Side-by-Side Data Preview */}
      <section className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
            <h3 className="font-display text-sm font-bold text-[#0B1530]">
              Data Preview Comparison
            </h3>
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#F4F7FC] rounded-lg border border-slate-200/70">
            <button
              type="button"
              onClick={() => setPreviewTab('cleaned')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                previewTab === 'cleaned'
                  ? 'bg-[#0B1530] text-white'
                  : 'text-slate-600 hover:text-[#0B1530]'
              }`}
            >
              Cleaned Standardized Output
            </button>
            <button
              type="button"
              onClick={() => setPreviewTab('raw')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                previewTab === 'raw'
                  ? 'bg-[#0B1530] text-white'
                  : 'text-slate-600 hover:text-[#0B1530]'
              }`}
            >
              Original Raw Records
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-[11px]">
            <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
              <tr>
                {previewCols.slice(0, 11).map((col) => (
                  <th key={col} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {previewRows.slice(0, 10).map((r, i) => (
                <tr key={i} className="hover:bg-slate-50/70">
                  {previewCols.slice(0, 11).map((col) => (
                    <td
                      key={col}
                      className="px-3 py-2 font-mono text-slate-700 whitespace-nowrap max-w-[160px] truncate"
                    >
                      {String(r[col] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
