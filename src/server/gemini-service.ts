import { GoogleGenAI, Type } from '@google/genai';
import type { AiInsightStructured, AnalyticsResponse } from '../types/salesnova.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to enable AI Business Insights.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function buildGroundedDataContext(
  businessName: string,
  currency: string,
  analytics: AnalyticsResponse
) {
  return {
    businessName,
    currency,
    datasetName: analytics.dataset?.name ?? 'Unknown',
    isDemoData: analytics.dataset?.isDemo ?? false,
    dateRange: analytics.dateBounds,
    kpis: analytics.kpis,
    pythonStatistics: analytics.pythonMetrics ?? null,
    monthlyTrend: analytics.monthlyTrend.slice(-12),
    categories: analytics.categoryBreakdown,
    regions: analytics.regionBreakdown,
    topStates: analytics.stateBreakdown.slice(0, 8),
    topProductsByRevenue: analytics.productPerformance.slice(0, 10),
    bottomOrLossProducts: [...analytics.productPerformance]
      .sort((a, b) => a.profit - b.profit)
      .slice(0, 6),
    discountBands: analytics.discountBands,
    customerSummary: {
      hasCustomerData: analytics.customerAnalytics.hasCustomerData,
      totalCustomers: analytics.customerAnalytics.totalCustomers,
      newCustomers: analytics.customerAnalytics.newCustomers,
      repeatCustomers: analytics.customerAnalytics.repeatCustomers,
      avgSpendPerCustomer: analytics.customerAnalytics.avgSpendPerCustomer,
      avgPurchaseFrequency: analytics.customerAnalytics.avgPurchaseFrequency,
      rfmSegments: analytics.customerAnalytics.rfmSegments,
      topCustomers: analytics.customerAnalytics.topCustomers.slice(0, 5),
    },
  };
}

export async function generateExecutiveInsights(
  businessName: string,
  currency: string,
  analytics: AnalyticsResponse
): Promise<AiInsightStructured> {
  const ai = getGeminiClient();
  const context = buildGroundedDataContext(businessName, currency, analytics);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze the following verified e-commerce sales analytics JSON for "${businessName}" (Currency: ${currency}) and generate an executive business intelligence report.\n\nDATA:\n${JSON.stringify(context)}`,
    config: {
      systemInstruction:
        'You are SALESNOVA AI, a senior e-commerce business intelligence analyst. Base EVERY statement, finding, and recommendation strictly on the provided calculated JSON metrics. Never invent, extrapolate, or guess numbers that are not present in the JSON. Always cite exact figures (revenue, profit, margin %, discount %, product/category/region names) as evidence. Keep prose concise, executive, and actionable.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          executiveSummary: {
            type: Type.STRING,
            description: '2-3 sentence executive summary grounded in the exact revenue, profit, margin, and trend numbers.',
          },
          keyFindings: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                metricEvidence: {
                  type: Type.STRING,
                  description: 'Exact numerical evidence from the JSON (e.g., "$48,210 revenue · 31.4% margin").',
                },
                impact: {
                  type: Type.STRING,
                  description: 'One of: positive, warning, negative',
                },
                detail: { type: Type.STRING },
              },
            },
          },
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                priority: {
                  type: Type.STRING,
                  description: 'One of: High, Medium, Low',
                },
                action: { type: Type.STRING },
                expectedImpact: { type: Type.STRING },
                supportingEvidence: { type: Type.STRING },
              },
            },
          },
          riskAlerts: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty insight response.');
  }
  const parsed = JSON.parse(text) as AiInsightStructured;
  return {
    executiveSummary: parsed.executiveSummary || '',
    keyFindings: Array.isArray(parsed.keyFindings) ? parsed.keyFindings : [],
    recommendations: Array.isArray(parsed.recommendations) ? parsed.recommendations : [],
    riskAlerts: Array.isArray(parsed.riskAlerts) ? parsed.riskAlerts : [],
  };
}

export async function askBusinessAssistant(
  businessName: string,
  currency: string,
  analytics: AnalyticsResponse,
  question: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): Promise<{
  answer: string;
  supportingMetrics: Array<{ label: string; value: string }>;
  followUpQuestions: string[];
}> {
  const ai = getGeminiClient();
  const context = buildGroundedDataContext(businessName, currency, analytics);

  const recentHistory = history
    .slice(-6)
    .map((h) => `${h.role === 'user' ? 'Business Owner' : 'SALESNOVA AI'}: ${h.content}`)
    .join('\n');

  const prompt = `VERIFIED BUSINESS DATA JSON:\n${JSON.stringify(context)}\n\nRECENT CONVERSATION:\n${recentHistory || 'None'}\n\nBUSINESS OWNER QUESTION:\n${question}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are SALESNOVA AI Business Assistant. Answer the business owner’s question using ONLY the verified numbers in the provided JSON data. Never fabricate figures, dates, customers, or products. If a requested metric is missing from the dataset, explicitly state that it is not present in the uploaded data. Provide crisp analytical explanations with concrete recommendations and exact supporting numerical evidence.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: {
            type: Type.STRING,
            description: 'Clear, structured plain-language analytical answer citing exact metrics from the JSON. Use short paragraphs or numbered points.',
          },
          supportingMetrics: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                label: { type: Type.STRING },
                value: { type: Type.STRING },
              },
            },
            description: '3 to 5 key calculated numbers from the JSON that directly back up the answer.',
          },
          followUpQuestions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '3 concise relevant follow-up business questions.',
          },
        },
      },
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty response.');
  }
  const parsed = JSON.parse(text) as {
    answer: string;
    supportingMetrics: Array<{ label: string; value: string }>;
    followUpQuestions: string[];
  };
  return {
    answer: parsed.answer || '',
    supportingMetrics: Array.isArray(parsed.supportingMetrics) ? parsed.supportingMetrics : [],
    followUpQuestions: Array.isArray(parsed.followUpQuestions) ? parsed.followUpQuestions : [],
  };
}
