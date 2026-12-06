import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Loader2,
  Send,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import type { AiInsightStructured, AnalyticsFilters } from '../types/salesnova';

const SUGGESTED_QUESTIONS = [
  'Why did my revenue change in recent months?',
  'Which products generate the most profit and which need attention?',
  'Which category performs best on both revenue and margin?',
  'What is my most profitable region?',
  'Are discounts hurting my overall profitability?',
  'What are my best-performing months and what should I focus on next month?',
];

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
  supportingMetrics?: Array<{ label: string; value: string }>;
  followUpQuestions?: string[];
}

interface AiInsightsPageProps {
  businessId: number;
  filters: AnalyticsFilters;
  cachedInsights: AiInsightStructured | null;
  onInsightsGenerated: (insights: AiInsightStructured) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}

export const AiInsightsPage: React.FC<AiInsightsPageProps> = ({
  businessId,
  filters,
  cachedInsights,
  onInsightsGenerated,
  onNotify,
}) => {
  const [generatingReport, setGeneratingReport] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [chatTurns, setChatTurns] = useState<ChatTurn[]>([]);

  const handleGenerateSummary = async () => {
    setGeneratingReport(true);
    setReportError(null);
    try {
      const res = await apiFetch<{ insights: AiInsightStructured }>(
        `/api/businesses/${businessId}/ai/insights`,
        {
          method: 'POST',
          body: JSON.stringify({ filters }),
        }
      );
      onInsightsGenerated(res.insights);
      onNotify('success', 'Executive AI insights generated from your live calculated metrics.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to generate AI insights.';
      setReportError(msg);
      onNotify('error', msg);
    } finally {
      setGeneratingReport(false);
    }
  };

  const submitQuestion = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed || asking) return;
    setQuestion('');
    const nextHistory = [...chatTurns, { role: 'user' as const, content: trimmed }];
    setChatTurns(nextHistory);
    setAsking(true);

    try {
      const res = await apiFetch<{
        answer: string;
        supportingMetrics: Array<{ label: string; value: string }>;
        followUpQuestions: string[];
      }>(`/api/businesses/${businessId}/ai/ask`, {
        method: 'POST',
        body: JSON.stringify({
          question: trimmed,
          filters,
          history: nextHistory.map((h) => ({ role: h.role, content: h.content })),
        }),
      });
      setChatTurns((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.answer,
          supportingMetrics: res.supportingMetrics,
          followUpQuestions: res.followUpQuestions,
        },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to contact Gemini AI assistant.';
      setChatTurns((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `Unable to complete analysis: ${msg}`,
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Executive Automated Insights Card */}
      <section className="bg-white rounded-xl border border-slate-200/90 p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#0B1530] text-white flex items-center justify-center shrink-0">
              <Sparkles className="w-5 h-5 text-[#60A5FA]" />
            </div>
            <div>
              <h2 className="font-display text-base font-bold text-[#0B1530]">
                Gemini AI Executive Business Briefing
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Grounded strictly in your current calculated KPIs, monthly trends, product margins,
                discount bands, and regional totals.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={generatingReport}
            onClick={handleGenerateSummary}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B1530] text-white text-xs font-semibold hover:bg-[#14264B] transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {generatingReport ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>
              {generatingReport
                ? 'Analyzing Business Metrics...'
                : cachedInsights
                  ? 'Refresh AI Executive Briefing'
                  : 'Generate AI Executive Briefing'}
            </span>
          </button>
        </div>

        {reportError && (
          <div className="mt-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-[#DC2626]">
            {reportError}
          </div>
        )}

        {cachedInsights && (
          <div className="mt-6 pt-6 border-t border-slate-200 space-y-6">
            <div>
              <h3 className="text-xs font-bold text-[#244A7C]">Executive Summary</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#0B1530]">
                {cachedInsights.executiveSummary}
              </p>
            </div>

            {cachedInsights.keyFindings.length > 0 && (
              <div>
                <h3 className="text-xs font-bold text-[#244A7C] mb-3">
                  Key Analytical Findings & Numerical Evidence
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {cachedInsights.keyFindings.map((f, idx) => (
                    <div
                      key={idx}
                      className="p-4 rounded-lg bg-[#F4F7FC] border border-slate-200/80 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-[#0B1530]">{f.title}</p>
                        <span
                          className={`text-[11px] font-semibold capitalize ${
                            f.impact === 'negative'
                              ? 'text-[#DC2626]'
                              : f.impact === 'warning'
                                ? 'text-[#D97706]'
                                : 'text-[#16A34A]'
                          }`}
                        >
                          {f.impact}
                        </span>
                      </div>
                      <p className="font-mono text-xs font-semibold text-[#244A7C]">
                        {f.metricEvidence}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">{f.detail}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {cachedInsights.recommendations.length > 0 && (
              <div>
                <h3 className="text-xs font-bold text-[#244A7C] mb-3">
                  Prioritized Action Recommendations
                </h3>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                  {cachedInsights.recommendations.map((rec, idx) => (
                    <div key={idx} className="p-4 flex flex-col sm:flex-row sm:items-start gap-3">
                      <span
                        className={`text-xs font-bold whitespace-nowrap w-20 shrink-0 ${
                          rec.priority === 'High'
                            ? 'text-[#DC2626]'
                            : rec.priority === 'Medium'
                              ? 'text-[#D97706]'
                              : 'text-[#16A34A]'
                        }`}
                      >
                        {rec.priority} Priority
                      </span>
                      <div className="space-y-1 text-xs">
                        <p className="font-semibold text-[#0B1530]">{rec.action}</p>
                        <p className="text-slate-600">{rec.expectedImpact}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          Evidence: {rec.supportingEvidence}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {cachedInsights.riskAlerts.length > 0 && (
              <div className="p-4 rounded-lg bg-amber-50/70 border border-amber-200/80 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-[#D97706]" />
                  <span>Watchlist & Risk Alerts</span>
                </div>
                <ul className="space-y-1 text-xs text-amber-900/90 pl-6 list-disc">
                  {cachedInsights.riskAlerts.map((alert, i) => (
                    <li key={i}>{alert}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Interactive Business Q&A Assistant */}
      <section className="bg-white rounded-xl border border-slate-200/90 overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Bot className="w-5 h-5 text-[#244A7C]" />
            <div>
              <h3 className="font-display text-sm font-bold text-[#0B1530]">
                Ask SALESNOVA AI About Your Business
              </h3>
              <p className="text-xs text-slate-500">
                Natural-language analytics backed by supporting figures from your active dataset
              </p>
            </div>
          </div>
        </div>

        {/* Suggested Prompts */}
        <div className="px-6 py-3.5 bg-[#F4F7FC] border-b border-slate-200/70 flex flex-wrap gap-2">
          {SUGGESTED_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={asking}
              onClick={() => submitQuestion(q)}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-medium text-[#0B1530] hover:border-[#3B82F6] hover:text-[#244A7C] transition-colors text-left"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Conversation Thread */}
        <div className="p-6 space-y-5 min-h-[280px] max-h-[520px] overflow-y-auto">
          {chatTurns.length === 0 ? (
            <div className="text-center py-10 text-xs text-slate-500 max-w-md mx-auto">
              <TrendingUp className="w-7 h-7 text-slate-300 mx-auto mb-2.5" />
              <p className="font-semibold text-[#0B1530]">Ready to analyze your real sales data</p>
              <p className="mt-1">
                Click any business question above or ask your own question below. Every answer
                includes verifiable figures from your dataset.
              </p>
            </div>
          ) : (
            chatTurns.map((turn, i) => (
              <div
                key={i}
                className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-3xl rounded-xl p-4 text-xs leading-relaxed ${
                    turn.role === 'user'
                      ? 'bg-[#0B1530] text-white'
                      : 'bg-[#F4F7FC] border border-slate-200 text-[#0B1530] space-y-3'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{turn.content}</p>

                  {turn.supportingMetrics && turn.supportingMetrics.length > 0 && (
                    <div className="pt-3 border-t border-slate-200/90">
                      <p className="text-[11px] font-bold text-[#244A7C] mb-2 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                        <span>Supporting Calculated Evidence</span>
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {turn.supportingMetrics.map((m, mi) => (
                          <div key={mi} className="bg-white rounded-md border border-slate-200 px-3 py-2">
                            <p className="text-[10px] text-slate-500">{m.label}</p>
                            <p className="font-mono font-semibold text-[#0B1530] mt-0.5">{m.value}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {turn.followUpQuestions && turn.followUpQuestions.length > 0 && (
                    <div className="pt-2 flex flex-wrap gap-1.5">
                      {turn.followUpQuestions.map((fq, fi) => (
                        <button
                          key={fi}
                          type="button"
                          onClick={() => submitQuestion(fq)}
                          className="text-[11px] font-medium text-[#244A7C] hover:text-[#0B1530] underline underline-offset-2 mr-2"
                        >
                          {fq}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {asking && (
            <div className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin text-[#3B82F6]" />
              <span>Gemini AI is analyzing your dataset metrics...</span>
            </div>
          )}
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitQuestion(question);
          }}
          className="p-4 border-t border-slate-200 bg-white flex items-center gap-3"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question about revenue, profit margins, products, discounts, or regions..."
            className="flex-1 px-4 py-2.5 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
          />
          <button
            type="submit"
            disabled={asking || !question.trim()}
            className="flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#0B1530] text-white text-xs font-semibold hover:bg-[#14264B] transition-colors disabled:opacity-45 whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Ask AI</span>
          </button>
        </form>
      </section>
    </div>
  );
};
