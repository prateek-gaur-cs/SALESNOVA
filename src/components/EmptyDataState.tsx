import React from 'react';
import { Database, Sparkles, UploadCloud } from 'lucide-react';

interface EmptyDataStateProps {
  title?: string;
  description?: string;
  onUploadClick: () => void;
  onLoadDemo: () => void;
  loadingDemo: boolean;
}

export const EmptyDataState: React.FC<EmptyDataStateProps> = ({
  title = 'No Sales Dataset Loaded Yet',
  description = 'Upload your store’s CSV or Excel order export to unlock live KPIs, interactive charts, Python data cleaning, SQL queries, and Gemini AI insights—or load our sample retail dataset to explore immediately.',
  onUploadClick,
  onLoadDemo,
  loadingDemo,
}) => {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-10 text-center max-w-2xl mx-auto my-8">
      <div className="w-12 h-12 rounded-xl bg-[#F4F7FC] border border-slate-200 text-[#244A7C] flex items-center justify-center mx-auto">
        <Database className="w-6 h-6" />
      </div>
      <h2 className="mt-4 font-display text-xl font-bold text-[#0B1530]">{title}</h2>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-lg mx-auto">{description}</p>
      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={onUploadClick}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#0B1530] text-white text-sm font-semibold hover:bg-[#14264B] transition-colors"
        >
          <UploadCloud className="w-4 h-4" />
          <span>Upload CSV / Excel File</span>
        </button>
        <button
          type="button"
          disabled={loadingDemo}
          onClick={onLoadDemo}
          className="flex items-center gap-2 px-5 py-2.5 rounded-lg border border-slate-300 bg-white text-[#0B1530] text-sm font-semibold hover:bg-slate-50 transition-colors disabled:opacity-50"
        >
          <Sparkles className="w-4 h-4 text-[#3B82F6]" />
          <span>{loadingDemo ? 'Loading Sample Dataset...' : 'Load Sample Retail Dataset'}</span>
        </button>
      </div>
    </div>
  );
};
