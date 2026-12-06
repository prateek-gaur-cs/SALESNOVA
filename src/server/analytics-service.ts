import { and, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  businesses,
  categories,
  customers,
  datasets,
  orderItems,
  orders,
  products,
  regions,
} from '../db/schema.ts';
import type {
  AnalyticsFilters,
  AnalyticsResponse,
  CleaningAction,
  DataQualityReport,
  DatasetSummary,
  OrderRecord,
} from '../types/salesnova.ts';
import { analyzeMetricsPython } from './python-bridge.ts';

export function mapDatasetSummary(ds: typeof datasets.$inferSelect): DatasetSummary {
  let columnMapping: Record<string, string> = {};
  let qualityReport: DataQualityReport | null = null;
  let cleaningLog: CleaningAction[] = [];
  try {
    columnMapping = JSON.parse(ds.columnMappingJson || '{}');
  } catch {
    columnMapping = {};
  }
  try {
    const qr = JSON.parse(ds.qualityReportJson || '{}');
    qualityReport = qr && typeof qr.totalRecords === 'number' ? qr : null;
  } catch {
    qualityReport = null;
  }
  try {
    cleaningLog = JSON.parse(ds.cleaningLogJson || '[]');
  } catch {
    cleaningLog = [];
  }

  return {
    id: ds.id,
    businessId: ds.businessId,
    name: ds.name,
    originalFilename: ds.originalFilename,
    fileType: ds.fileType,
    isDemo: ds.isDemo,
    status: ds.status,
    rowCount: ds.rowCount,
    columnCount: ds.columnCount,
    validRowCount: ds.validRowCount,
    invalidRowCount: ds.invalidRowCount,
    missingValueCount: ds.missingValueCount,
    duplicateCount: ds.duplicateCount,
    columnMapping,
    qualityReport,
    cleaningLog,
    cleanedAt: ds.cleanedAt ? ds.cleanedAt.toISOString() : null,
    createdAt: ds.createdAt.toISOString(),
  };
}

function resolveDateRange(
  preset: AnalyticsFilters['datePreset'],
  startDate: string,
  endDate: string,
  maxDateInDataset: string | null
): { start: string | null; end: string | null } {
  if (preset === 'all') return { start: null, end: null };
  if (preset === 'custom') {
    return { start: startDate || null, end: endDate || null };
  }

  // Anchor relative date presets to the latest date present in the dataset (or today)
  // so historical uploads remain inspectable with 7d/30d/90d presets!
  const anchorStr = maxDateInDataset || new Date().toISOString().slice(0, 10);
  const anchor = new Date(`${anchorStr}T00:00:00Z`);
  const fmt = (d: Date) => d.toISOString().slice(0, 10);

  if (preset === 'today') {
    return { start: anchorStr, end: anchorStr };
  }
  if (preset === '7d') {
    const s = new Date(anchor.getTime() - 6 * 86400000);
    return { start: fmt(s), end: anchorStr };
  }
  if (preset === '30d') {
    const s = new Date(anchor.getTime() - 29 * 86400000);
    return { start: fmt(s), end: anchorStr };
  }
  if (preset === '90d') {
    const s = new Date(anchor.getTime() - 89 * 86400000);
    return { start: fmt(s), end: anchorStr };
  }
  if (preset === 'this_month') {
    const s = `${anchorStr.slice(0, 7)}-01`;
    return { start: s, end: anchorStr };
  }
  if (preset === 'this_year') {
    const s = `${anchorStr.slice(0, 4)}-01-01`;
    return { start: s, end: anchorStr };
  }
  return { start: null, end: null };
}

export async function getActiveDatasetForBusiness(businessId: number, requestedDatasetId?: number) {
  const [biz] = await db.select().from(businesses).where(eq(businesses.id, businessId)).limit(1);
  if (!biz) return null;

  const dsId = requestedDatasetId ?? biz.activeDatasetId;
  if (dsId) {
    const rows = await db
      .select()
      .from(datasets)
      .where(and(eq(datasets.id, dsId), eq(datasets.businessId, businessId)))
      .limit(1);
    if (rows.length > 0) return rows[0];
  }

  const fallback = await db
    .select()
    .from(datasets)
    .where(eq(datasets.businessId, businessId))
    .limit(1);
  return fallback[0] ?? null;
}

export async function computeBusinessAnalytics(
  businessId: number,
  filters: AnalyticsFilters,
  datasetId?: number
): Promise<AnalyticsResponse> {
  const activeDs = await getActiveDatasetForBusiness(businessId, datasetId);

  if (!activeDs) {
    return {
      hasData: false,
      dataset: null,
      dateBounds: { minDate: null, maxDate: null },
      filterOptions: { categories: [], regions: [], products: [] },
      kpis: {
        totalRevenue: 0,
        totalProfit: 0,
        totalOrders: 0,
        totalUnitsSold: 0,
        totalCustomers: 0,
        averageOrderValue: 0,
        averageProfitMargin: 0,
        revenueGrowthPct: null,
        profitGrowthPct: null,
        totalDiscountValue: 0,
        avgDiscountPct: 0,
        repeatCustomerRate: 0,
      },
      monthlyTrend: [],
      dailyTrend: [],
      yearlySummary: [],
      categoryBreakdown: [],
      regionBreakdown: [],
      stateBreakdown: [],
      cityBreakdown: [],
      productPerformance: [],
      discountBands: [],
      customerAnalytics: {
        hasCustomerData: false,
        totalCustomers: 0,
        newCustomers: 0,
        repeatCustomers: 0,
        avgSpendPerCustomer: 0,
        avgPurchaseFrequency: 0,
        topCustomers: [],
        rfmSegments: [],
      },
    };
  }

  // Load joined order items for this business & dataset strictly
  const rows = await db
    .select({
      itemId: orderItems.id,
      orderId: orderItems.orderId,
      orderCode: orders.orderCode,
      orderDate: orderItems.orderDate,
      quantity: orderItems.quantity,
      unitPrice: orderItems.unitPrice,
      sales: orderItems.sales,
      discount: orderItems.discount,
      profit: orderItems.profit,
      cost: orderItems.cost,
      productName: products.productName,
      sku: products.sku,
      categoryName: categories.name,
      subCategory: categories.subCategory,
      regionName: regions.regionName,
      state: regions.state,
      city: regions.city,
      customerCode: customers.customerCode,
      customerName: customers.customerName,
      segment: customers.segment,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orderItems.orderId, orders.id))
    .leftJoin(products, eq(orderItems.productId, products.id))
    .leftJoin(categories, eq(orderItems.categoryId, categories.id))
    .leftJoin(regions, eq(orderItems.regionId, regions.id))
    .leftJoin(customers, eq(orderItems.customerId, customers.id))
    .where(and(eq(orderItems.businessId, businessId), eq(orderItems.datasetId, activeDs.id)));

  // Compute global filter options and date bounds across the dataset
  const categorySet = new Set<string>();
  const regionSet = new Set<string>();
  const productSet = new Set<string>();
  let minDate: string | null = null;
  let maxDate: string | null = null;

  for (const r of rows) {
    if (r.categoryName) categorySet.add(r.categoryName);
    if (r.regionName) regionSet.add(r.regionName);
    if (r.productName) productSet.add(r.productName);
    if (!minDate || r.orderDate < minDate) minDate = r.orderDate;
    if (!maxDate || r.orderDate > maxDate) maxDate = r.orderDate;
  }

  const { start, end } = resolveDateRange(
    filters.datePreset,
    filters.startDate,
    filters.endDate,
    maxDate
  );

  // Filter rows in memory (already scoped to single businessId + datasetId)
  const filtered = rows.filter((r) => {
    if (start && r.orderDate < start) return false;
    if (end && r.orderDate > end) return false;
    if (filters.category && filters.category !== 'all' && (r.categoryName || 'Uncategorized') !== filters.category) {
      return false;
    }
    if (filters.region && filters.region !== 'all' && (r.regionName || 'Unassigned') !== filters.region) {
      return false;
    }
    if (filters.product && filters.product !== 'all' && (r.productName || 'Unknown') !== filters.product) {
      return false;
    }
    return true;
  });

  // Aggregations
  let totalRevenue = 0;
  let totalProfit = 0;
  let totalUnitsSold = 0;
  let totalDiscountSum = 0;
  let totalDiscountValue = 0;

  const orderSet = new Set<number>();
  const customerSet = new Set<string>();

  const monthlyMap = new Map<
    string,
    { revenue: number; profit: number; orders: Set<number>; units: number; discountSum: number; count: number }
  >();
  const dailyMap = new Map<string, { revenue: number; profit: number; orders: Set<number> }>();
  const yearlyMap = new Map<string, { revenue: number; profit: number; orders: Set<number> }>();
  const catMap = new Map<
    string,
    { subCats: Set<string>; revenue: number; profit: number; units: number; orders: Set<number>; discountSum: number; count: number }
  >();
  const regMap = new Map<
    string,
    { revenue: number; profit: number; orders: Set<number>; units: number; customers: Set<string> }
  >();
  const stateMap = new Map<string, { region: string; revenue: number; profit: number; orders: Set<number> }>();
  const cityMap = new Map<
    string,
    { state: string; region: string; revenue: number; profit: number; orders: Set<number> }
  >();
  const prodMap = new Map<
    string,
    {
      sku: string;
      productName: string;
      category: string;
      unitsSold: number;
      revenue: number;
      profit: number;
      discountSum: number;
      count: number;
      orders: Set<number>;
    }
  >();

  const discountBandsMap = new Map<string, { orders: Set<number>; revenue: number; profit: number }>([
    ['No Discount (0%)', { orders: new Set(), revenue: 0, profit: 0 }],
    ['Low (1%–10%)', { orders: new Set(), revenue: 0, profit: 0 }],
    ['Medium (11%–25%)', { orders: new Set(), revenue: 0, profit: 0 }],
    ['High (>25%)', { orders: new Set(), revenue: 0, profit: 0 }],
  ]);

  const custAgg = new Map<
    string,
    {
      customerCode: string;
      customerName: string;
      segment: string;
      region: string;
      orders: Set<number>;
      totalSpend: number;
      totalProfit: number;
      lastOrderDate: string;
    }
  >();

  for (const r of filtered) {
    const rev = Number(r.sales) || 0;
    const prof = Number(r.profit) || 0;
    const qty = Number(r.quantity) || 0;
    const disc = Number(r.discount) || 0;

    totalRevenue += rev;
    totalProfit += prof;
    totalUnitsSold += qty;
    totalDiscountSum += disc;
    if (disc > 0 && disc < 1) {
      totalDiscountValue += rev * (disc / (1 - disc));
    }

    orderSet.add(r.orderId);
    const custKey = r.customerCode || r.customerName || '';
    if (custKey) customerSet.add(custKey);

    const month = r.orderDate.slice(0, 7);
    const mEntry = monthlyMap.get(month) ?? {
      revenue: 0,
      profit: 0,
      orders: new Set<number>(),
      units: 0,
      discountSum: 0,
      count: 0,
    };
    mEntry.revenue += rev;
    mEntry.profit += prof;
    mEntry.orders.add(r.orderId);
    mEntry.units += qty;
    mEntry.discountSum += disc;
    mEntry.count += 1;
    monthlyMap.set(month, mEntry);

    const dEntry = dailyMap.get(r.orderDate) ?? { revenue: 0, profit: 0, orders: new Set<number>() };
    dEntry.revenue += rev;
    dEntry.profit += prof;
    dEntry.orders.add(r.orderId);
    dailyMap.set(r.orderDate, dEntry);

    const year = r.orderDate.slice(0, 4);
    const yEntry = yearlyMap.get(year) ?? { revenue: 0, profit: 0, orders: new Set<number>() };
    yEntry.revenue += rev;
    yEntry.profit += prof;
    yEntry.orders.add(r.orderId);
    yearlyMap.set(year, yEntry);

    const catName = r.categoryName || 'Uncategorized';
    const cEntry = catMap.get(catName) ?? {
      subCats: new Set<string>(),
      revenue: 0,
      profit: 0,
      units: 0,
      orders: new Set<number>(),
      discountSum: 0,
      count: 0,
    };
    if (r.subCategory) cEntry.subCats.add(r.subCategory);
    cEntry.revenue += rev;
    cEntry.profit += prof;
    cEntry.units += qty;
    cEntry.orders.add(r.orderId);
    cEntry.discountSum += disc;
    cEntry.count += 1;
    catMap.set(catName, cEntry);

    const regName = r.regionName || 'Unassigned';
    const regEntry = regMap.get(regName) ?? {
      revenue: 0,
      profit: 0,
      orders: new Set<number>(),
      units: 0,
      customers: new Set<string>(),
    };
    regEntry.revenue += rev;
    regEntry.profit += prof;
    regEntry.orders.add(r.orderId);
    regEntry.units += qty;
    if (custKey) regEntry.customers.add(custKey);
    regMap.set(regName, regEntry);

    if (r.state && r.state !== 'Unknown') {
      const sKey = `${r.state}::${regName}`;
      const sEntry = stateMap.get(sKey) ?? { region: regName, revenue: 0, profit: 0, orders: new Set<number>() };
      sEntry.revenue += rev;
      sEntry.profit += prof;
      sEntry.orders.add(r.orderId);
      stateMap.set(sKey, sEntry);
    }

    if (r.city && r.city !== 'Unknown') {
      const ciKey = `${r.city}::${r.state || 'Unknown'}::${regName}`;
      const ciEntry = cityMap.get(ciKey) ?? {
        state: r.state || 'Unknown',
        region: regName,
        revenue: 0,
        profit: 0,
        orders: new Set<number>(),
      };
      ciEntry.revenue += rev;
      ciEntry.profit += prof;
      ciEntry.orders.add(r.orderId);
      cityMap.set(ciKey, ciEntry);
    }

    const prodName = r.productName || 'Unknown Product';
    const pKey = `${r.sku || 'SKU'}::${prodName}`;
    const pEntry = prodMap.get(pKey) ?? {
      sku: r.sku || 'N/A',
      productName: prodName,
      category: catName,
      unitsSold: 0,
      revenue: 0,
      profit: 0,
      discountSum: 0,
      count: 0,
      orders: new Set<number>(),
    };
    pEntry.unitsSold += qty;
    pEntry.revenue += rev;
    pEntry.profit += prof;
    pEntry.discountSum += disc;
    pEntry.count += 1;
    pEntry.orders.add(r.orderId);
    prodMap.set(pKey, pEntry);

    const bandName =
      disc === 0
        ? 'No Discount (0%)'
        : disc <= 0.1
          ? 'Low (1%–10%)'
          : disc <= 0.25
            ? 'Medium (11%–25%)'
            : 'High (>25%)';
    const bEntry = discountBandsMap.get(bandName)!;
    bEntry.orders.add(r.orderId);
    bEntry.revenue += rev;
    bEntry.profit += prof;

    if (custKey) {
      const cuEntry = custAgg.get(custKey) ?? {
        customerCode: r.customerCode || custKey,
        customerName: r.customerName || custKey,
        segment: r.segment || 'Consumer',
        region: regName,
        orders: new Set<number>(),
        totalSpend: 0,
        totalProfit: 0,
        lastOrderDate: r.orderDate,
      };
      cuEntry.orders.add(r.orderId);
      cuEntry.totalSpend += rev;
      cuEntry.totalProfit += prof;
      if (r.orderDate > cuEntry.lastOrderDate) cuEntry.lastOrderDate = r.orderDate;
      custAgg.set(custKey, cuEntry);
    }
  }

  const totalOrders = orderSet.size;
  const totalCustomers = customerSet.size;
  const averageOrderValue = totalOrders > 0 ? totalRevenue / totalOrders : 0;
  const averageProfitMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;
  const avgDiscountPct = filtered.length > 0 ? (totalDiscountSum / filtered.length) * 100 : 0;

  const monthlyTrend = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      month,
      revenue: Math.round(v.revenue * 100) / 100,
      profit: Math.round(v.profit * 100) / 100,
      orders: v.orders.size,
      units: v.units,
      marginPct: v.revenue > 0 ? Math.round((v.profit / v.revenue) * 1000) / 10 : 0,
      avgDiscountPct: v.count > 0 ? Math.round((v.discountSum / v.count) * 1000) / 10 : 0,
    }));

  // Revenue & profit growth: compare second half of monthly series vs first half (or latest month vs prior month)
  let revenueGrowthPct: number | null = null;
  let profitGrowthPct: number | null = null;
  if (monthlyTrend.length >= 2) {
    const prev = monthlyTrend[monthlyTrend.length - 2];
    const curr = monthlyTrend[monthlyTrend.length - 1];
    if (prev.revenue > 0) {
      revenueGrowthPct = Math.round(((curr.revenue - prev.revenue) / prev.revenue) * 1000) / 10;
    }
    if (Math.abs(prev.profit) > 0) {
      profitGrowthPct = Math.round(((curr.profit - prev.profit) / Math.abs(prev.profit)) * 1000) / 10;
    }
  }

  const dailyTrend = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-90)
    .map(([date, v]) => ({
      date,
      revenue: Math.round(v.revenue * 100) / 100,
      profit: Math.round(v.profit * 100) / 100,
      orders: v.orders.size,
    }));

  const yearlySummary = Array.from(yearlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([year, v]) => ({
      year,
      revenue: Math.round(v.revenue * 100) / 100,
      profit: Math.round(v.profit * 100) / 100,
      orders: v.orders.size,
      marginPct: v.revenue > 0 ? Math.round((v.profit / v.revenue) * 1000) / 10 : 0,
    }));

  const categoryBreakdown = Array.from(catMap.entries())
    .map(([category, v]) => ({
      category,
      subCategories: Array.from(v.subCats).sort(),
      revenue: Math.round(v.revenue * 100) / 100,
      profit: Math.round(v.profit * 100) / 100,
      units: v.units,
      orders: v.orders.size,
      marginPct: v.revenue > 0 ? Math.round((v.profit / v.revenue) * 1000) / 10 : 0,
      revenueSharePct: totalRevenue > 0 ? Math.round((v.revenue / totalRevenue) * 1000) / 10 : 0,
      profitSharePct: totalProfit !== 0 ? Math.round((v.profit / Math.abs(totalProfit)) * 1000) / 10 : 0,
      avgDiscountPct: v.count > 0 ? Math.round((v.discountSum / v.count) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const regionBreakdown = Array.from(regMap.entries())
    .map(([region, v]) => ({
      region,
      revenue: Math.round(v.revenue * 100) / 100,
      profit: Math.round(v.profit * 100) / 100,
      orders: v.orders.size,
      units: v.units,
      customers: v.customers.size,
      marginPct: v.revenue > 0 ? Math.round((v.profit / v.revenue) * 1000) / 10 : 0,
      revenueSharePct: totalRevenue > 0 ? Math.round((v.revenue / totalRevenue) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const stateBreakdown = Array.from(stateMap.entries())
    .map(([key, v]) => ({
      state: key.split('::')[0],
      region: v.region,
      revenue: Math.round(v.revenue * 100) / 100,
      profit: Math.round(v.profit * 100) / 100,
      orders: v.orders.size,
      marginPct: v.revenue > 0 ? Math.round((v.profit / v.revenue) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  const cityBreakdown = Array.from(cityMap.entries())
    .map(([key, v]) => ({
      city: key.split('::')[0],
      state: v.state,
      region: v.region,
      revenue: Math.round(v.revenue * 100) / 100,
      profit: Math.round(v.profit * 100) / 100,
      orders: v.orders.size,
      marginPct: v.revenue > 0 ? Math.round((v.profit / v.revenue) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 20);

  const productPerformance = Array.from(prodMap.values())
    .map((p) => {
      const marginPct = p.revenue > 0 ? Math.round((p.profit / p.revenue) * 1000) / 10 : 0;
      const status: 'Star' | 'Healthy' | 'Watch' | 'Loss-Making' =
        p.profit < 0
          ? 'Loss-Making'
          : marginPct >= 28
            ? 'Star'
            : marginPct >= 14
              ? 'Healthy'
              : 'Watch';
      return {
        sku: p.sku,
        productName: p.productName,
        category: p.category,
        unitsSold: p.unitsSold,
        revenue: Math.round(p.revenue * 100) / 100,
        profit: Math.round(p.profit * 100) / 100,
        marginPct,
        revenueSharePct: totalRevenue > 0 ? Math.round((p.revenue / totalRevenue) * 1000) / 10 : 0,
        avgDiscountPct: p.count > 0 ? Math.round((p.discountSum / p.count) * 1000) / 10 : 0,
        orders: p.orders.size,
        status,
      };
    })
    .sort((a, b) => b.revenue - a.revenue);

  const discountBands = Array.from(discountBandsMap.entries()).map(([band, v]) => ({
    band,
    orders: v.orders.size,
    revenue: Math.round(v.revenue * 100) / 100,
    profit: Math.round(v.profit * 100) / 100,
    marginPct: v.revenue > 0 ? Math.round((v.profit / v.revenue) * 1000) / 10 : 0,
  }));

  // Customer Analytics + RFM segmentation (only computed when real customer data exists)
  const hasCustomerData = custAgg.size > 0;
  let newCustomers = 0;
  let repeatCustomers = 0;
  const anchorTime = maxDate ? new Date(`${maxDate}T00:00:00Z`).getTime() : Date.now();
  const rfmBuckets = new Map<string, { count: number; revenue: number; freqSum: number }>();

  const customerList = Array.from(custAgg.values()).map((c) => {
    const orderCount = c.orders.size;
    if (orderCount > 1) repeatCustomers += 1;
    else newCustomers += 1;

    const daysSince = Math.max(
      0,
      Math.round((anchorTime - new Date(`${c.lastOrderDate}T00:00:00Z`).getTime()) / 86400000)
    );
    let rfmSegment = 'Potential Loyalist';
    if (orderCount >= 6 && daysSince <= 60) rfmSegment = 'Champions';
    else if (orderCount >= 4 && daysSince <= 105) rfmSegment = 'Loyal Customers';
    else if (daysSince > 150 && orderCount >= 3) rfmSegment = 'At Risk';
    else if (daysSince > 180) rfmSegment = 'Hibernating';
    else if (orderCount === 1 && daysSince <= 60) rfmSegment = 'New Customers';

    const b = rfmBuckets.get(rfmSegment) ?? { count: 0, revenue: 0, freqSum: 0 };
    b.count += 1;
    b.revenue += c.totalSpend;
    b.freqSum += orderCount;
    rfmBuckets.set(rfmSegment, b);

    return {
      customerCode: c.customerCode,
      customerName: c.customerName,
      segment: c.segment,
      region: c.region,
      orders: orderCount,
      totalSpend: Math.round(c.totalSpend * 100) / 100,
      totalProfit: Math.round(c.totalProfit * 100) / 100,
      avgOrderValue: orderCount > 0 ? Math.round((c.totalSpend / orderCount) * 100) / 100 : 0,
      lastOrderDate: c.lastOrderDate,
      rfmSegment,
    };
  });

  customerList.sort((a, b) => b.totalSpend - a.totalSpend);

  const repeatCustomerRate =
    totalCustomers > 0 ? Math.round((repeatCustomers / totalCustomers) * 1000) / 10 : 0;
  const avgSpendPerCustomer = totalCustomers > 0 ? totalRevenue / totalCustomers : 0;
  const avgPurchaseFrequency = totalCustomers > 0 ? totalOrders / totalCustomers : 0;

  const rfmSegments = Array.from(rfmBuckets.entries())
    .map(([segment, v]) => ({
      segment,
      customerCount: v.count,
      revenue: Math.round(v.revenue * 100) / 100,
      avgFrequency: v.count > 0 ? Math.round((v.freqSum / v.count) * 10) / 10 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);

  // Enrich with Python statistical calculations
  let pythonMetrics;
  try {
    pythonMetrics = await analyzeMetricsPython(
      filtered.map((r) => ({
        orderId: r.orderId,
        orderCode: r.orderCode,
        productName: r.productName || 'Unknown',
        sales: r.sales,
        profit: r.profit,
        discount: r.discount,
      }))
    );
  } catch (err) {
    console.error('Python statistical enrichment skipped:', err);
  }

  return {
    hasData: true,
    dataset: mapDatasetSummary(activeDs),
    dateBounds: { minDate, maxDate },
    filterOptions: {
      categories: Array.from(categorySet).sort(),
      regions: Array.from(regionSet).sort(),
      products: Array.from(productSet).sort(),
    },
    kpis: {
      totalRevenue: Math.round(totalRevenue * 100) / 100,
      totalProfit: Math.round(totalProfit * 100) / 100,
      totalOrders,
      totalUnitsSold,
      totalCustomers,
      averageOrderValue: Math.round(averageOrderValue * 100) / 100,
      averageProfitMargin: Math.round(averageProfitMargin * 10) / 10,
      revenueGrowthPct,
      profitGrowthPct,
      totalDiscountValue: Math.round(totalDiscountValue * 100) / 100,
      avgDiscountPct: Math.round(avgDiscountPct * 10) / 10,
      repeatCustomerRate,
    },
    monthlyTrend,
    dailyTrend,
    yearlySummary,
    categoryBreakdown,
    regionBreakdown,
    stateBreakdown,
    cityBreakdown,
    productPerformance,
    discountBands,
    customerAnalytics: {
      hasCustomerData,
      totalCustomers,
      newCustomers,
      repeatCustomers,
      avgSpendPerCustomer: Math.round(avgSpendPerCustomer * 100) / 100,
      avgPurchaseFrequency: Math.round(avgPurchaseFrequency * 100) / 100,
      topCustomers: customerList.slice(0, 30),
      rfmSegments,
    },
    pythonMetrics,
  };
}

export async function getOrdersTransactions(
  businessId: number,
  params: {
    search?: string;
    region?: string;
    status?: string;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
    datasetId?: number;
  }
): Promise<{ orders: OrderRecord[]; total: number; page: number; pageSize: number }> {
  const activeDs = await getActiveDatasetForBusiness(businessId, params.datasetId);
  if (!activeDs) {
    return { orders: [], total: 0, page: 1, pageSize: 20 };
  }

  const rows = await db
    .select({
      id: orders.id,
      orderCode: orders.orderCode,
      orderDate: orders.orderDate,
      customerName: customers.customerName,
      customerCode: customers.customerCode,
      regionName: regions.regionName,
      state: regions.state,
      city: regions.city,
      paymentMethod: orders.paymentMethod,
      status: orders.status,
      totalSales: orders.totalSales,
      totalProfit: orders.totalProfit,
      totalDiscount: orders.totalDiscount,
      totalQuantity: orders.totalQuantity,
    })
    .from(orders)
    .leftJoin(customers, eq(orders.customerId, customers.id))
    .leftJoin(regions, eq(orders.regionId, regions.id))
    .where(and(eq(orders.businessId, businessId), eq(orders.datasetId, activeDs.id)));

  // Attach product & category summaries per order
  const itemRows = await db
    .select({
      orderId: orderItems.orderId,
      productName: products.productName,
      categoryName: categories.name,
    })
    .from(orderItems)
    .leftJoin(products, eq(orderItems.productId, products.id))
    .leftJoin(categories, eq(orderItems.categoryId, categories.id))
    .where(and(eq(orderItems.businessId, businessId), eq(orderItems.datasetId, activeDs.id)));

  const orderMeta = new Map<number, { cats: Set<string>; prods: Set<string> }>();
  for (const it of itemRows) {
    const m = orderMeta.get(it.orderId) ?? { cats: new Set<string>(), prods: new Set<string>() };
    if (it.categoryName) m.cats.add(it.categoryName);
    if (it.productName) m.prods.add(it.productName);
    orderMeta.set(it.orderId, m);
  }

  let mapped: OrderRecord[] = rows.map((r) => {
    const meta = orderMeta.get(r.id);
    return {
      id: r.id,
      orderCode: r.orderCode,
      orderDate: r.orderDate,
      customerName: r.customerName || 'Guest Customer',
      customerCode: r.customerCode || '—',
      regionName: r.regionName || 'Unassigned',
      state: r.state || '—',
      city: r.city || '—',
      paymentMethod: r.paymentMethod,
      status: r.status,
      totalSales: r.totalSales,
      totalProfit: r.totalProfit,
      totalDiscount: r.totalDiscount,
      totalQuantity: r.totalQuantity,
      categories: meta ? Array.from(meta.cats).join(', ') : 'Uncategorized',
      products: meta ? Array.from(meta.prods).join(', ') : '—',
    };
  });

  if (params.search && params.search.trim()) {
    const q = params.search.trim().toLowerCase();
    mapped = mapped.filter(
      (o) =>
        o.orderCode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.products.toLowerCase().includes(q) ||
        o.categories.toLowerCase().includes(q) ||
        o.city.toLowerCase().includes(q)
    );
  }
  if (params.region && params.region !== 'all') {
    mapped = mapped.filter((o) => o.regionName === params.region);
  }
  if (params.status && params.status !== 'all') {
    mapped = mapped.filter((o) => o.status === params.status);
  }

  const sortDir = params.sortDir === 'asc' ? 1 : -1;
  const sortBy = params.sortBy || 'orderDate';
  mapped.sort((a, b) => {
    if (sortBy === 'totalSales') return (a.totalSales - b.totalSales) * sortDir;
    if (sortBy === 'totalProfit') return (a.totalProfit - b.totalProfit) * sortDir;
    if (sortBy === 'totalQuantity') return (a.totalQuantity - b.totalQuantity) * sortDir;
    if (sortBy === 'orderCode') return a.orderCode.localeCompare(b.orderCode) * sortDir;
    return a.orderDate.localeCompare(b.orderDate) * sortDir;
  });

  const pageSize = Math.min(100, Math.max(5, params.pageSize ?? 20));
  const page = Math.max(1, params.page ?? 1);
  const start = (page - 1) * pageSize;

  return {
    orders: mapped.slice(start, start + pageSize),
    total: mapped.length,
    page,
    pageSize,
  };
}
