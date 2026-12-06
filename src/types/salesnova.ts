export type NavPageId =
  | 'dashboard'
  | 'sales-analytics'
  | 'revenue-analysis'
  | 'product-performance'
  | 'category-analysis'
  | 'customer-analytics'
  | 'regional-analytics'
  | 'orders-transactions'
  | 'data-management'
  | 'data-cleaning'
  | 'ai-insights'
  | 'sql-analytics'
  | 'reports-exports'
  | 'business-settings'
  | 'user-profile';

export interface UserProfile {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  authProvider: string;
  role: string;
  jobTitle: string;
  phone: string;
  createdAt?: string;
}

export interface BusinessProfile {
  id: number;
  ownerUserId: number;
  name: string;
  businessType: string;
  country: string;
  currency: string;
  timezone: string;
  fiscalYearStart: string;
  targetMarginPct: number;
  activeDatasetId: number | null;
  preferences: {
    defaultDateRange?: string;
    lowMarginThreshold?: number;
    highDiscountThreshold?: number;
    emailDigest?: boolean;
  };
  createdAt?: string;
}

export interface DatasetSummary {
  id: number;
  businessId: number;
  name: string;
  originalFilename: string;
  fileType: string;
  isDemo: boolean;
  status: string;
  rowCount: number;
  columnCount: number;
  validRowCount: number;
  invalidRowCount: number;
  missingValueCount: number;
  duplicateCount: number;
  columnMapping: Record<string, string>;
  qualityReport: DataQualityReport | null;
  cleaningLog: CleaningAction[];
  cleanedAt: string | null;
  createdAt: string;
}

export interface CleaningAction {
  id: string;
  type: string;
  description: string;
  affectedCount: number;
  severity: 'info' | 'warning' | 'critical';
  enabled: boolean;
  details?: string;
}

export interface DataQualityReport {
  totalRecords: number;
  validRecords: number;
  invalidRecords: number;
  missingValues: number;
  duplicateRecords: number;
  outlierCount: number;
  emptyRows: number;
  dateParseIssues: number;
  negativeValueIssues: number;
  categoryInconsistencies: number;
  completenessScore: number;
  columnStats: Array<{
    column: string;
    inferredType: string;
    missingCount: number;
    uniqueCount: number;
    sampleValues: string[];
  }>;
  proposedActions: CleaningAction[];
  finalCleanedRecords: number;
  engine: string;
}

export interface AnalyticsFilters {
  datePreset: 'all' | 'today' | '7d' | '30d' | '90d' | 'this_month' | 'this_year' | 'custom';
  startDate: string;
  endDate: string;
  category: string;
  region: string;
  product: string;
}

export interface AnalyticsResponse {
  hasData: boolean;
  dataset: DatasetSummary | null;
  dateBounds: { minDate: string | null; maxDate: string | null };
  filterOptions: {
    categories: string[];
    regions: string[];
    products: string[];
  };
  kpis: {
    totalRevenue: number;
    totalProfit: number;
    totalOrders: number;
    totalUnitsSold: number;
    totalCustomers: number;
    averageOrderValue: number;
    averageProfitMargin: number;
    revenueGrowthPct: number | null;
    profitGrowthPct: number | null;
    totalDiscountValue: number;
    avgDiscountPct: number;
    repeatCustomerRate: number;
  };
  monthlyTrend: Array<{
    month: string;
    revenue: number;
    profit: number;
    orders: number;
    units: number;
    marginPct: number;
    avgDiscountPct: number;
  }>;
  dailyTrend: Array<{
    date: string;
    revenue: number;
    profit: number;
    orders: number;
  }>;
  yearlySummary: Array<{
    year: string;
    revenue: number;
    profit: number;
    orders: number;
    marginPct: number;
  }>;
  categoryBreakdown: Array<{
    category: string;
    subCategories: string[];
    revenue: number;
    profit: number;
    units: number;
    orders: number;
    marginPct: number;
    revenueSharePct: number;
    profitSharePct: number;
    avgDiscountPct: number;
  }>;
  regionBreakdown: Array<{
    region: string;
    revenue: number;
    profit: number;
    orders: number;
    units: number;
    customers: number;
    marginPct: number;
    revenueSharePct: number;
  }>;
  stateBreakdown: Array<{
    state: string;
    region: string;
    revenue: number;
    profit: number;
    orders: number;
    marginPct: number;
  }>;
  cityBreakdown: Array<{
    city: string;
    state: string;
    region: string;
    revenue: number;
    profit: number;
    orders: number;
    marginPct: number;
  }>;
  productPerformance: Array<{
    sku: string;
    productName: string;
    category: string;
    unitsSold: number;
    revenue: number;
    profit: number;
    marginPct: number;
    revenueSharePct: number;
    avgDiscountPct: number;
    orders: number;
    status: 'Star' | 'Healthy' | 'Watch' | 'Loss-Making';
  }>;
  discountBands: Array<{
    band: string;
    orders: number;
    revenue: number;
    profit: number;
    marginPct: number;
  }>;
  customerAnalytics: {
    hasCustomerData: boolean;
    totalCustomers: number;
    newCustomers: number;
    repeatCustomers: number;
    avgSpendPerCustomer: number;
    avgPurchaseFrequency: number;
    topCustomers: Array<{
      customerCode: string;
      customerName: string;
      segment: string;
      region: string;
      orders: number;
      totalSpend: number;
      totalProfit: number;
      avgOrderValue: number;
      lastOrderDate: string;
      rfmSegment: string;
    }>;
    rfmSegments: Array<{
      segment: string;
      customerCount: number;
      revenue: number;
      avgFrequency: number;
    }>;
  };
  pythonMetrics?: {
    engine: string;
    revenueStdDev: number;
    profitStdDev: number;
    discountProfitCorrelation: number | null;
    medianOrderValue: number;
    p90OrderValue: number;
    lossMakingProductCount: number;
  };
}

export interface OrderRecord {
  id: number;
  orderCode: string;
  orderDate: string;
  customerName: string;
  customerCode: string;
  regionName: string;
  state: string;
  city: string;
  paymentMethod: string;
  status: string;
  totalSales: number;
  totalProfit: number;
  totalDiscount: number;
  totalQuantity: number;
  categories: string;
  products: string;
}

export interface SqlPreset {
  id: string;
  title: string;
  category: string;
  businessQuestion: string;
  sql: string;
  explanation: string;
  sqlConcepts: string[];
}

export interface SqlQueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  rowCount: number;
  executionMs: number;
  sqlExecuted: string;
  engine: string;
}

export interface AiInsightStructured {
  executiveSummary: string;
  keyFindings: Array<{
    title: string;
    metricEvidence: string;
    impact: 'positive' | 'warning' | 'negative';
    detail: string;
  }>;
  recommendations: Array<{
    priority: 'High' | 'Medium' | 'Low';
    action: string;
    expectedImpact: string;
    supportingEvidence: string;
  }>;
  riskAlerts: string[];
}
