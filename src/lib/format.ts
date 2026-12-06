import Papa from 'papaparse';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getActiveBearerToken } from './api';
import type { AiInsightStructured, AnalyticsResponse, BusinessProfile } from '../types/salesnova';

export function formatCurrency(value: number, currency = 'USD', compact = false): string {
  const safeCurrency = /^[A-Z]{3}$/.test(currency) ? currency : 'USD';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: safeCurrency,
      notation: compact && Math.abs(value) >= 10000 ? 'compact' : 'standard',
      maximumFractionDigits: compact ? 1 : Math.abs(value) >= 1000 ? 0 : 2,
    }).format(value || 0);
  } catch {
    return `$${(value || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  }
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(value || 0);
}

export function formatPercent(value: number | null | undefined, signed = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  const sign = signed && value > 0 ? '+' : '';
  return `${sign}${value.toFixed(1)}%`;
}

export type ReportTypeId =
  | 'executive'
  | 'sales'
  | 'revenue'
  | 'profitability'
  | 'products'
  | 'customers'
  | 'regional'
  | 'ai_insights';

export interface ReportPayload {
  reportType: ReportTypeId;
  reportTitle: string;
  business: BusinessProfile;
  periodLabel: string;
  analytics: AnalyticsResponse;
  aiInsights: AiInsightStructured | null;
}

function getReportTableData(payload: ReportPayload): {
  headers: string[];
  rows: Array<Array<string | number>>;
  findings: string[];
  recommendations: string[];
} {
  const { reportType, analytics, business, aiInsights } = payload;
  const cur = business.currency;
  const k = analytics.kpis;

  const topCat = analytics.categoryBreakdown[0];
  const topReg = analytics.regionBreakdown[0];
  const topProd = analytics.productPerformance[0];
  const lossProds = analytics.productPerformance.filter((p) => p.profit < 0);

  const findings: string[] = [
    `Total revenue reached ${formatCurrency(k.totalRevenue, cur)} across ${formatNumber(k.totalOrders)} orders and ${formatNumber(k.totalUnitsSold)} units sold.`,
    `Net profit totaled ${formatCurrency(k.totalProfit, cur)} with an average profit margin of ${formatPercent(k.averageProfitMargin)} and AOV of ${formatCurrency(k.averageOrderValue, cur)}.`,
  ];
  if (topCat) {
    findings.push(
      `Leading category is ${topCat.category} generating ${formatCurrency(topCat.revenue, cur)} (${topCat.revenueSharePct}% of revenue, ${topCat.marginPct}% margin).`
    );
  }
  if (topReg) {
    findings.push(
      `Top region is ${topReg.region} with ${formatCurrency(topReg.revenue, cur)} in sales and ${formatCurrency(topReg.profit, cur)} profit.`
    );
  }
  if (lossProds.length > 0) {
    findings.push(
      `${lossProds.length} SKU(s) are currently unprofitable, led by ${lossProds[0].productName} (${formatCurrency(lossProds[0].profit, cur)}).`
    );
  }

  const recommendations: string[] = aiInsights?.recommendations?.length
    ? aiInsights.recommendations.map((r) => `[${r.priority}] ${r.action} — ${r.expectedImpact}`)
    : [
        lossProds.length > 0
          ? `Review discounting and supplier costs on ${lossProds[0].productName} to eliminate negative margin leakage.`
          : 'Maintain disciplined promotional discounting below 15% to protect gross margin.',
        topCat
          ? `Double down on inventory and cross-sell campaigns within ${topCat.category} (${topCat.marginPct}% margin).`
          : 'Focus marketing budget on highest-margin product categories.',
        analytics.customerAnalytics.hasCustomerData
          ? `Launch retention offers targeting single-order buyers to lift repeat customer rate above ${k.repeatCustomerRate}%.`
          : 'Capture customer identifiers on orders to unlock RFM cohort retention analytics.',
      ];

  if (reportType === 'products') {
    return {
      headers: ['SKU', 'Product', 'Category', 'Units', 'Revenue', 'Profit', 'Margin %', 'Avg Disc %', 'Status'],
      rows: analytics.productPerformance.map((p) => [
        p.sku,
        p.productName,
        p.category,
        p.unitsSold,
        p.revenue,
        p.profit,
        p.marginPct,
        p.avgDiscountPct,
        p.status,
      ]),
      findings,
      recommendations,
    };
  }

  if (reportType === 'customers') {
    return {
      headers: ['Customer Code', 'Customer Name', 'Segment', 'Region', 'Orders', 'Lifetime Spend', 'Profit', 'AOV', 'RFM Segment'],
      rows: analytics.customerAnalytics.topCustomers.map((c) => [
        c.customerCode,
        c.customerName,
        c.segment,
        c.region,
        c.orders,
        c.totalSpend,
        c.totalProfit,
        c.avgOrderValue,
        c.rfmSegment,
      ]),
      findings,
      recommendations,
    };
  }

  if (reportType === 'regional') {
    return {
      headers: ['Region', 'Orders', 'Units', 'Customers', 'Revenue', 'Profit', 'Margin %', 'Revenue Share %'],
      rows: analytics.regionBreakdown.map((r) => [
        r.region,
        r.orders,
        r.units,
        r.customers,
        r.revenue,
        r.profit,
        r.marginPct,
        r.revenueSharePct,
      ]),
      findings,
      recommendations,
    };
  }

  if (reportType === 'profitability') {
    return {
      headers: ['Discount Band', 'Orders', 'Revenue', 'Profit', 'Profit Margin %'],
      rows: analytics.discountBands.map((b) => [b.band, b.orders, b.revenue, b.profit, b.marginPct]),
      findings,
      recommendations,
    };
  }

  if (reportType === 'ai_insights' && aiInsights) {
    return {
      headers: ['Finding', 'Metric Evidence', 'Impact', 'Detail'],
      rows: aiInsights.keyFindings.map((f) => [f.title, f.metricEvidence, f.impact, f.detail]),
      findings: [aiInsights.executiveSummary, ...aiInsights.riskAlerts],
      recommendations,
    };
  }

  // Default: sales, revenue, executive -> Monthly performance breakdown
  return {
    headers: ['Month', 'Orders', 'Units Sold', 'Revenue', 'Profit', 'Margin %', 'Avg Discount %'],
    rows: analytics.monthlyTrend.map((m) => [
      m.month,
      m.orders,
      m.units,
      m.revenue,
      m.profit,
      m.marginPct,
      m.avgDiscountPct,
    ]),
    findings: topProd
      ? [...findings, `Top product by revenue: ${topProd.productName} (${formatCurrency(topProd.revenue, cur)}).`]
      : findings,
    recommendations,
  };
}

function safeCell(v: string | number): string | number {
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) return `'${v}`;
  return v;
}

export function exportReportCsv(payload: ReportPayload) {
  const { headers, rows } = getReportTableData(payload);
  const objects = rows.map((r) => {
    const obj: Record<string, string | number> = {};
    headers.forEach((h, i) => {
      obj[h] = safeCell(r[i] ?? '');
    });
    return obj;
  });
  const csv = Papa.unparse(objects);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `salesnova_${payload.reportType}_report.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function exportReportXlsx(payload: ReportPayload) {
  const { headers, rows, findings, recommendations } = getReportTableData(payload);
  const k = payload.analytics.kpis;
  const cur = payload.business.currency;

  const summaryRows = [
    ['SALESNOVA BUSINESS INTELLIGENCE REPORT'],
    ['Report Title', payload.reportTitle],
    ['Business Name', payload.business.name],
    ['Reporting Period', payload.periodLabel],
    ['Dataset', payload.analytics.dataset?.name || 'N/A'],
    ['Generated At', new Date().toLocaleString()],
    [],
    ['KEY PERFORMANCE INDICATORS'],
    ['Total Revenue', formatCurrency(k.totalRevenue, cur)],
    ['Total Profit', formatCurrency(k.totalProfit, cur)],
    ['Total Orders', k.totalOrders],
    ['Total Units Sold', k.totalUnitsSold],
    ['Total Customers', k.totalCustomers],
    ['Average Order Value', formatCurrency(k.averageOrderValue, cur)],
    ['Average Profit Margin', `${k.averageProfitMargin}%`],
    ['MoM Revenue Growth', formatPercent(k.revenueGrowthPct, true)],
    [],
    ['ANALYTICAL FINDINGS'],
    ...findings.map((f, i) => [`Finding ${i + 1}`, safeCell(f)]),
    [],
    ['RECOMMENDATIONS'],
    ...recommendations.map((r, i) => [`Recommendation ${i + 1}`, safeCell(r)]),
  ];

  const dataRows = [headers, ...rows.map((r) => r.map((c) => safeCell(c)))];
  const token = await getActiveBearerToken();
  const headersMap: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headersMap.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api/businesses/${payload.business.id}/reports/export-xlsx`, {
    method: 'POST',
    headers: headersMap,
    body: JSON.stringify({
      filename: `salesnova_${payload.reportType}_report.xlsx`,
      summaryRows,
      dataRows,
    }),
  });
  if (!res.ok) {
    throw new Error('Failed to generate Excel (.xlsx) report.');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `salesnova_${payload.reportType}_report.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportReportPdf(payload: ReportPayload) {
  const { headers, rows, findings, recommendations } = getReportTableData(payload);
  const k = payload.analytics.kpis;
  const cur = payload.business.currency;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Navy Executive Header Bar
  doc.setFillColor(11, 21, 48);
  doc.rect(0, 0, pageWidth, 82, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('SALESNOVA', 40, 34);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(191, 219, 254);
  doc.text(payload.reportTitle, 40, 52);
  doc.text(
    `${payload.business.name}  |  Period: ${payload.periodLabel}  |  Dataset: ${payload.analytics.dataset?.name || 'N/A'}`,
    40,
    68
  );

  // KPI Grid
  let y = 104;
  doc.setTextColor(11, 21, 48);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Key Performance Indicators', 40, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    margin: { left: 40, right: 40 },
    head: [['Revenue', 'Net Profit', 'Orders', 'Units Sold', 'AOV', 'Profit Margin']],
    body: [
      [
        formatCurrency(k.totalRevenue, cur),
        formatCurrency(k.totalProfit, cur),
        formatNumber(k.totalOrders),
        formatNumber(k.totalUnitsSold),
        formatCurrency(k.averageOrderValue, cur),
        `${k.averageProfitMargin}%`,
      ],
    ],
    headStyles: { fillColor: [20, 38, 75], textColor: 255, fontSize: 9 },
    bodyStyles: { fontSize: 9.5, fontStyle: 'bold', textColor: [11, 21, 48] },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY ?? y + 60) + 22;

  // Analytical Findings
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('Analytical Findings', 40, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  for (const f of findings.slice(0, 5)) {
    const lines = doc.splitTextToSize(`• ${f}`, pageWidth - 80);
    doc.text(lines, 44, y);
    y += lines.length * 13 + 3;
  }

  y += 10;
  doc.setTextColor(11, 21, 48);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('Detailed Data Breakdown', 40, y);
  y += 10;

  autoTable(doc, {
    startY: y,
    margin: { left: 40, right: 40 },
    head: [headers],
    body: rows.slice(0, 35).map((r) => r.map((c) => String(c))),
    headStyles: { fillColor: [36, 74, 124], textColor: 255, fontSize: 8.5 },
    bodyStyles: { fontSize: 8, textColor: [15, 23, 42] },
    alternateRowStyles: { fillColor: [244, 247, 252] },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = ((doc as any).lastAutoTable?.finalY ?? y + 100) + 22;
  if (y > doc.internal.pageSize.getHeight() - 120) {
    doc.addPage();
    y = 50;
  }

  doc.setTextColor(11, 21, 48);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('Strategic Recommendations', 40, y);
  y += 14;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  for (const r of recommendations.slice(0, 5)) {
    const lines = doc.splitTextToSize(`• ${r}`, pageWidth - 80);
    doc.text(lines, 44, y);
    y += lines.length * 13 + 4;
  }

  doc.save(`salesnova_${payload.reportType}_report.pdf`);
}
