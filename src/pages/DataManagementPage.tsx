import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { apiDownloadFile, apiFetch } from '../lib/api';
import type { DataQualityReport, DatasetSummary } from '../types/salesnova';

interface InspectResponse {
  filename: string;
  fileType: 'csv' | 'xlsx';
  rowCount: number;
  columnCount: number;
  columns: string[];
  previewRows: Record<string, unknown>[];
  possibleDateColumns: string[];
  numericalColumns: string[];
  suggestedMapping: Record<string, string>;
  standardFields: Array<{ key: string; label: string; required: boolean }>;
  qualityPreview: DataQualityReport;
  rawRows: Record<string, unknown>[];
}

interface DataManagementPageProps {
  businessId: number;
  activeDatasetId: number | null;
  onDatasetChanged: () => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onOpenCleaning: () => void;
}

export const DataManagementPage: React.FC<DataManagementPageProps> = ({
  businessId,
  activeDatasetId,
  onDatasetChanged,
  onNotify,
  onOpenCleaning,
}) => {
  const [datasets, setDatasets] = useState<DatasetSummary[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [loadingDemo, setLoadingDemo] = useState(false);
  const [inspected, setInspected] = useState<InspectResponse | null>(null);
  const [datasetName, setDatasetName] = useState('');
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [confirmRevenueMapping, setConfirmRevenueMapping] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadDatasets = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await apiFetch<{ datasets: DatasetSummary[] }>(
        `/api/businesses/${businessId}/datasets`
      );
      setDatasets(res.datasets);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load datasets.');
    } finally {
      setLoadingList(false);
    }
  }, [businessId, onNotify]);

  useEffect(() => {
    loadDatasets();
  }, [loadDatasets]);

  const handleFileSelected = async (file: File) => {
    const ext = file.name.toLowerCase();
    if (!ext.endsWith('.csv') && !ext.endsWith('.xlsx') && !ext.endsWith('.xls')) {
      onNotify('error', 'Unsupported format. Please upload a .csv or .xlsx file.');
      return;
    }

    setInspecting(true);
    setInspected(null);
    setConfirmRevenueMapping(false);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await apiFetch<InspectResponse>(
        `/api/businesses/${businessId}/datasets/inspect`,
        {
          method: 'POST',
          body: formData,
        }
      );
      setInspected(res);
      setDatasetName(file.name.replace(/\.(csv|xlsx|xls)$/i, ''));
      setMapping(res.suggestedMapping || {});
      onNotify(
        'info',
        `Inspected "${res.filename}" (${res.rowCount} rows, ${res.columnCount} columns). Verify column mappings below.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to parse uploaded file.');
    } finally {
      setInspecting(false);
    }
  };

  const handleCommit = async () => {
    if (!inspected) return;
    if (!mapping.order_date || !mapping.product_name || (!mapping.sales && !mapping.unit_price)) {
      onNotify(
        'error',
        'Map Order Date, Product Name, and Sales Amount (or Unit Price) before processing.'
      );
      return;
    }
    if (!confirmRevenueMapping) {
      onNotify('error', 'Please confirm that your revenue and profit field mappings are accurate.');
      return;
    }

    setCommitting(true);
    try {
      const res = await apiFetch<{ dataset: DatasetSummary; cleanedCount: number }>(
        `/api/businesses/${businessId}/datasets/commit`,
        {
          method: 'POST',
          body: JSON.stringify({
            name: datasetName.trim() || inspected.filename,
            originalFilename: inspected.filename,
            fileType: inspected.fileType,
            rawRows: inspected.rawRows,
            mapping,
          }),
        }
      );
      setInspected(null);
      await loadDatasets();
      onDatasetChanged();
      onNotify(
        'success',
        `Dataset "${res.dataset.name}" processed (${res.cleanedCount} cleaned rows) and activated across all analytics views.`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to ingest dataset.');
    } finally {
      setCommitting(false);
    }
  };

  const handleLoadDemo = async () => {
    setLoadingDemo(true);
    try {
      await apiFetch(`/api/businesses/${businessId}/datasets/load-demo`, { method: 'POST' });
      await loadDatasets();
      onDatasetChanged();
      onNotify('success', 'Sample Retail E-Commerce Dataset loaded in Demo Mode.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load demo dataset.');
    } finally {
      setLoadingDemo(false);
    }
  };

  const handleActivate = async (datasetId: number) => {
    try {
      await apiFetch(`/api/businesses/${businessId}/datasets/${datasetId}/activate`, {
        method: 'POST',
      });
      await loadDatasets();
      onDatasetChanged();
      onNotify('success', 'Active dataset switched. All charts and SQL tables updated.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to switch dataset.');
    }
  };

  const handleDelete = async (datasetId: number, name: string) => {
    try {
      await apiFetch(`/api/businesses/${businessId}/datasets/${datasetId}`, {
        method: 'DELETE',
      });
      await loadDatasets();
      onDatasetChanged();
      onNotify('info', `Deleted dataset "${name}".`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to delete dataset.');
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await apiDownloadFile('/api/sample-dataset/download', 'salesnova_sample_ecommerce.csv');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to download template.');
    }
  };

  const handleDownloadCleaned = async (ds: DatasetSummary, format: 'csv' | 'xlsx') => {
    try {
      await apiDownloadFile(
        `/api/businesses/${businessId}/datasets/${ds.id}/download-cleaned?format=${format}`,
        `${ds.name}_cleaned.${format}`
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to export cleaned file.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Data Upload Center */}
      <section className="bg-white rounded-xl border border-slate-200/90 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0B1530]">Data Upload Center</h2>
            <p className="mt-1 text-xs text-slate-500">
              Upload CSV or Excel (.xlsx) e-commerce order files. We inspect every column, suggest
              mappings, validate data quality with Python, and require your confirmation before
              processing.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-[#0B1530] hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Sample CSV</span>
            </button>
            <button
              type="button"
              disabled={loadingDemo}
              onClick={handleLoadDemo}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#3B82F6]/40 bg-[#3B82F6]/8 text-xs font-semibold text-[#244A7C] hover:bg-[#3B82F6]/15 transition-colors whitespace-nowrap disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{loadingDemo ? 'Loading Demo...' : 'Load Sample Retail Dataset'}</span>
            </button>
          </div>
        </div>

        {/* Drag-and-Drop Zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files?.[0];
            if (f) handleFileSelected(f);
          }}
          className={`rounded-xl border-2 border-dashed p-8 text-center transition-colors ${
            dragOver
              ? 'border-[#3B82F6] bg-[#3B82F6]/5'
              : 'border-slate-300 bg-[#F4F7FC]/60 hover:border-[#244A7C]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFileSelected(f);
              e.target.value = '';
            }}
          />
          <UploadCloud className="w-8 h-8 text-[#244A7C] mx-auto" />
          <p className="mt-3 text-sm font-semibold text-[#0B1530]">
            {inspecting
              ? 'Reading file & running Python column diagnostics...'
              : 'Drag and drop your CSV or Excel (.xlsx) sales dataset here'}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Supports Shopify, WooCommerce, Amazon, Stripe, or custom POS exports up to 15 MB
          </p>
          <button
            type="button"
            disabled={inspecting}
            onClick={() => fileInputRef.current?.click()}
            className="mt-4 px-5 py-2 rounded-lg bg-[#0B1530] text-white text-xs font-semibold hover:bg-[#14264B] transition-colors disabled:opacity-50"
          >
            Select File from Computer
          </button>
        </div>

        {/* Step 2: Post-Upload Inspection, Column Detection & Explicit Field Mapping */}
        {inspected && (
          <div className="mt-6 pt-6 border-t border-slate-200 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="font-display text-base font-bold text-[#0B1530]">
                  Inspect & Confirm Field Mappings: {inspected.filename}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  {inspected.rowCount} rows · {inspected.columnCount} columns ·{' '}
                  {inspected.possibleDateColumns.length} date column(s) ·{' '}
                  {inspected.numericalColumns.length} numerical column(s)
                </p>
              </div>
              <div className="w-full sm:w-72">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Dataset Display Name
                </label>
                <input
                  type="text"
                  value={datasetName}
                  onChange={(e) => setDatasetName(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-300 focus:outline-none focus:border-[#3B82F6]"
                />
              </div>
            </div>

            {/* Detected Column Types Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-lg bg-[#F4F7FC] border border-slate-200/80">
                <p className="font-semibold text-[#0B1530]">Detected Date Columns</p>
                <p className="mt-1 text-slate-600 font-mono">
                  {inspected.possibleDateColumns.length > 0
                    ? inspected.possibleDateColumns.join(', ')
                    : 'None detected automatically — map manually below'}
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#F4F7FC] border border-slate-200/80">
                <p className="font-semibold text-[#0B1530]">Detected Numerical Columns</p>
                <p className="mt-1 text-slate-600 font-mono truncate">
                  {inspected.numericalColumns.length > 0
                    ? inspected.numericalColumns.join(', ')
                    : 'None detected'}
                </p>
              </div>
              <div className="p-4 rounded-lg bg-[#F4F7FC] border border-slate-200/80">
                <p className="font-semibold text-[#0B1530]">Python Quality Pre-Check</p>
                <p className="mt-1 text-slate-600 font-mono">
                  {inspected.qualityPreview.completenessScore}% complete ·{' '}
                  {inspected.qualityPreview.duplicateRecords} duplicates ·{' '}
                  {inspected.qualityPreview.missingValues} missing cells
                </p>
              </div>
            </div>

            {/* Mapping Grid */}
            <div>
              <h4 className="text-xs font-bold text-[#0B1530] mb-2">
                Map Your File Columns to SALESNOVA Business Fields
              </h4>
              <p className="text-xs text-slate-500 mb-3">
                Required fields are marked with *. Profit is never fabricated if left unmapped.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {inspected.standardFields.map((field) => (
                  <div
                    key={field.key}
                    className="p-3 rounded-lg border border-slate-200 bg-white flex flex-col gap-1.5"
                  >
                    <label className="text-xs font-semibold text-[#0B1530]">
                      {field.label}
                      {field.required && <span className="text-[#DC2626] ml-0.5">*</span>}
                    </label>
                    <select
                      value={mapping[field.key] || ''}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs rounded-md border border-slate-300 bg-white focus:outline-none focus:border-[#3B82F6]"
                    >
                      <option value="">— Not Mapped —</option>
                      {inspected.columns.map((col) => (
                        <option key={col} value={col}>
                          {col}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Raw Preview Table */}
            <div>
              <h4 className="text-xs font-bold text-[#0B1530] mb-2">
                File Preview (First {inspected.previewRows.length} Records)
              </h4>
              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200">
                    <tr>
                      {inspected.columns.slice(0, 10).map((col) => (
                        <th key={col} className="px-3 py-2 font-semibold whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {inspected.previewRows.slice(0, 6).map((row, rIdx) => (
                      <tr key={rIdx}>
                        {inspected.columns.slice(0, 10).map((col) => (
                          <td
                            key={col}
                            className="px-3 py-2 font-mono text-slate-700 whitespace-nowrap max-w-[160px] truncate"
                          >
                            {String(row[col] ?? '')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Explicit Confirmation + Commit */}
            <div className="p-4 rounded-lg bg-[#F4F7FC] border border-slate-200 flex flex-wrap items-center justify-between gap-4">
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer max-w-xl">
                <input
                  type="checkbox"
                  checked={confirmRevenueMapping}
                  onChange={(e) => setConfirmRevenueMapping(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  I confirm that the mapped <strong>Order Date</strong> ({mapping.order_date || 'unmapped'}),{' '}
                  <strong>Sales / Revenue</strong> ({mapping.sales || mapping.unit_price || 'unmapped'}), and{' '}
                  <strong>Profit</strong> ({mapping.profit || 'not mapped'}) columns accurately represent my
                  uploaded file.
                </span>
              </label>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setInspected(null)}
                  className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={committing || !confirmRevenueMapping}
                  onClick={handleCommit}
                  className="flex items-center gap-2 px-5 py-2 rounded-lg bg-[#0B1530] text-white text-xs font-semibold hover:bg-[#14264B] transition-colors disabled:opacity-45"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{committing ? 'Cleaning & Ingesting to SQL...' : 'Confirm & Process Dataset'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Dataset Registry */}
      <section className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-bold text-[#0B1530]">
              Business Dataset Library
            </h3>
            <p className="text-xs text-slate-500">
              Real uploaded datasets and demo datasets are strictly separated. Switch active dataset
              anytime.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCleaning}
            className="text-xs font-semibold text-[#244A7C] hover:text-[#0B1530]"
          >
            Open Data Cleaning Studio →
          </button>
        </div>

        {loadingList ? (
          <div className="p-8 text-center text-xs text-slate-400">Loading datasets...</div>
        ) : datasets.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
            <Database className="w-6 h-6 text-slate-300" />
            <span>No datasets uploaded yet. Upload a file above or load the sample retail dataset.</span>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {datasets.map((ds) => {
              const isActive = ds.id === activeDatasetId;
              return (
                <div
                  key={ds.id}
                  className={`p-5 flex flex-wrap items-center justify-between gap-4 ${
                    isActive ? 'bg-[#3B82F6]/4' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-[#244A7C] shrink-0" />
                      <p className="text-sm font-bold text-[#0B1530] truncate">{ds.name}</p>
                      {isActive && (
                        <span className="text-xs font-semibold text-[#16A34A]">· Active</span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-500 font-mono">
                      {ds.originalFilename} · {ds.isDemo ? 'Demo Dataset' : 'Real Business Upload'} ·{' '}
                      {ds.validRowCount} cleaned / {ds.rowCount} raw rows · {ds.duplicateCount} dupes
                      removed
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => handleActivate(ds.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#0B1530] text-white text-xs font-semibold hover:bg-[#14264B]"
                      >
                        Set Active
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDownloadCleaned(ds, 'csv')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadCleaned(ds, 'xlsx')}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      XLSX
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(ds.id, ds.name)}
                      aria-label={`Delete ${ds.name}`}
                      className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-[#DC2626] hover:border-red-200"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Mapping Integrity Callout */}
      <div className="flex items-start gap-2.5 text-xs text-slate-500 px-1">
        <AlertCircle className="w-4 h-4 text-[#244A7C] shrink-0 mt-0.5" />
        <p>
          Original uploaded rows are preserved untouched inside your business workspace so you can
          re-run Python cleaning rules anytime without losing raw source records.
        </p>
      </div>
    </div>
  );
};
