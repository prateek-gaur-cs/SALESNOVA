import React, { useCallback, useEffect, useState } from 'react';
import Papa from 'papaparse';
import { AlertCircle, BookOpen, Download, Play, TerminalSquare } from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { SqlPreset, SqlQueryResult } from '../types/salesnova';

interface SqlAnalyticsPageProps {
  businessId: number;
  hasData: boolean;
}

export const SqlAnalyticsPage: React.FC<SqlAnalyticsPageProps> = ({ businessId, hasData }) => {
  const [presets, setPresets] = useState<SqlPreset[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<SqlPreset | null>(null);
  const [sqlText, setSqlText] = useState('');
  const [result, setResult] = useState<SqlQueryResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);

  const runSql = useCallback(
    async (queryToRun: string) => {
      if (!hasData || !queryToRun.trim()) return;
      setRunning(true);
      setError(null);
      try {
        const res = await apiFetch<SqlQueryResult>(`/api/businesses/${businessId}/sql/execute`, {
          method: 'POST',
          body: JSON.stringify({ sql: queryToRun }),
        });
        setResult(res);
      } catch (err) {
        setResult(null);
        setError(err instanceof Error ? err.message : 'Query execution failed.');
      } finally {
        setRunning(false);
      }
    },
    [businessId, hasData]
  );

  useEffect(() => {
    let active = true;
    apiFetch<{ presets: SqlPreset[] }>('/api/sql/presets')
      .then((res) => {
        if (!active) return;
        setPresets(res.presets);
        if (res.presets.length > 0) {
          setSelectedPreset(res.presets[0]);
          setSqlText(res.presets[0].sql);
          if (hasData) {
            runSql(res.presets[0].sql);
          }
        }
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [hasData, runSql]);

  const handleSelectPreset = (preset: SqlPreset) => {
    setSelectedPreset(preset);
    setSqlText(preset.sql);
    runSql(preset.sql);
  };

  const handleExportCsv = () => {
    if (!result || result.rows.length === 0) return;
    const csv = Papa.unparse(result.rows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `salesnova_sql_${selectedPreset?.id || 'custom'}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left Preset Library */}
      <aside className="lg:col-span-4 space-y-4">
        <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100">
            <h2 className="font-display text-sm font-bold text-[#0B1530]">
              Analytical SQL Library
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              CTEs, Window Functions, JOINs, CASE WHEN, HAVING & Subqueries
            </p>
          </div>
          <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
            {presets.map((p) => {
              const isSelected = selectedPreset?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handleSelectPreset(p)}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected ? 'bg-[#0B1530] text-white' : 'hover:bg-slate-50 text-[#0B1530]'
                  }`}
                >
                  <p className={`text-[11px] font-medium ${isSelected ? 'text-[#93C5FD]' : 'text-slate-400'}`}>
                    {p.category} · {p.sqlConcepts.slice(0, 2).join(' · ')}
                  </p>
                  <p className="mt-1 text-xs font-bold">{p.title}</p>
                  <p className={`mt-1 text-[11px] line-clamp-2 ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                    {p.businessQuestion}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Available Isolated Tables Reference */}
        <div className="bg-white rounded-xl border border-slate-200/90 p-5 text-xs space-y-2">
          <p className="font-display font-bold text-[#0B1530]">Available Scoped Tables</p>
          <p className="text-slate-500 leading-relaxed">
            Queries execute read-only inside your business & active dataset sandbox. Available
            tables:
          </p>
          <p className="font-mono text-[11px] text-[#244A7C] leading-relaxed">
            orders · order_items · products · categories · customers · regions
          </p>
        </div>
      </aside>

      {/* Right Query Editor + Explanation + Live Results */}
      <div className="lg:col-span-8 space-y-5">
        {/* Business Question & Explanation */}
        {selectedPreset && (
          <div className="bg-white rounded-xl border border-slate-200/90 p-5 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-[#244A7C]">Business Question</p>
                <h3 className="font-display text-base font-bold text-[#0B1530] mt-0.5">
                  {selectedPreset.businessQuestion}
                </h3>
              </div>
              <BookOpen className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">{selectedPreset.explanation}</p>
            <p className="text-[11px] font-mono text-slate-400">
              SQL Constructs: {selectedPreset.sqlConcepts.join(' · ')}
            </p>
          </div>
        )}

        {/* SQL Editor */}
        <div className="bg-white rounded-xl border border-slate-200/90 overflow-hidden">
          <div className="px-5 py-3 bg-[#0B1530] text-white flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <TerminalSquare className="w-4 h-4 text-[#60A5FA]" />
              <span>Read-Only SQL Query Workbench</span>
            </div>
            <button
              type="button"
              disabled={running || !hasData}
              onClick={() => runSql(sqlText)}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#3B82F6] text-white text-xs font-semibold hover:bg-[#2563EB] transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{running ? 'Executing...' : 'Run Query'}</span>
            </button>
          </div>
          <textarea
            value={sqlText}
            onChange={(e) => setSqlText(e.target.value)}
            rows={11}
            spellCheck={false}
            aria-label="SQL Query Editor"
            className="w-full p-4 font-mono text-xs leading-relaxed text-[#0B1530] bg-[#F8FAFC] focus:outline-none focus:bg-white border-b border-slate-200 resize-y"
          />

          {error && (
            <div className="p-4 bg-red-50 text-xs text-[#DC2626] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">SQL Execution Error</p>
                <p className="mt-0.5 font-mono">{error}</p>
              </div>
            </div>
          )}

          {result && (
            <div>
              <div className="px-5 py-3 bg-white border-b border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-slate-500">
                  Returned <strong className="font-mono text-[#0B1530]">{result.rowCount}</strong>{' '}
                  rows in <strong className="font-mono text-[#0B1530]">{result.executionMs}ms</strong>{' '}
                  · {result.engine}
                </span>
                {result.rows.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-slate-200 text-xs font-semibold text-[#0B1530] hover:bg-slate-50"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export CSV</span>
                  </button>
                )}
              </div>

              <div className="overflow-x-auto max-h-[380px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F4F7FC] text-slate-600 border-b border-slate-200 sticky top-0">
                    <tr>
                      {result.columns.map((col) => (
                        <th key={col} className="px-4 py-2.5 font-mono font-semibold whitespace-nowrap">
                          {col}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {result.rows.length === 0 ? (
                      <tr>
                        <td
                          colSpan={Math.max(1, result.columns.length)}
                          className="px-5 py-8 text-center text-slate-500"
                        >
                          Query executed successfully with 0 rows returned.
                        </td>
                      </tr>
                    ) : (
                      result.rows.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50/70">
                          {result.columns.map((col) => (
                            <td
                              key={col}
                              className="px-4 py-2.5 font-mono tabular-nums text-slate-700 whitespace-nowrap"
                            >
                              {row[col] === null || row[col] === undefined ? '—' : String(row[col])}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
