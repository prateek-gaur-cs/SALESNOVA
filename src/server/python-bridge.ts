import { spawn } from 'child_process';
import path from 'path';
import type { CleaningAction, DataQualityReport } from '../types/salesnova.ts';

const PYTHON_SCRIPT = path.resolve(process.cwd(), 'python', 'analytics_engine.py');
const FALLBACK_ENGINE = 'Node.js Built-In Analytics Engine (Python Fallback)';

class PythonUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PythonUnavailableError';
  }
}

function runWithExecutable<T>(
  executable: string,
  payload: Record<string, unknown>
): Promise<T> {
  return new Promise((resolve, reject) => {
    const proc = spawn(executable, [PYTHON_SCRIPT], {
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false,
    });

    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      proc.kill('SIGKILL');
      reject(new Error('Python analytics engine timed out.'));
    }, 25000);

    proc.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });

    proc.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
    });

    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    proc.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(stderr.trim() || `Python engine exited with code ${code}`));
        return;
      }
      try {
        resolve(JSON.parse(stdout) as T);
      } catch (parseErr) {
        reject(new Error(`Failed to parse Python engine response: ${(parseErr as Error).message}`));
      }
    });

    proc.stdin.write(JSON.stringify(payload));
    proc.stdin.end();
  });
}

async function runPythonEngine<T>(payload: Record<string, unknown>): Promise<T> {
  const candidates =
    process.platform === 'win32' ? ['python', 'py', 'python3'] : ['python3', 'python'];
  let lastError: unknown;
  for (const bin of candidates) {
    try {
      return await runWithExecutable<T>(bin, payload);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      const msg = err instanceof Error ? err.message : '';
      lastError = err;
      if (
        code === 'ENOENT' ||
        msg.includes('exited with code 9009') ||
        msg.includes('Microsoft Store')
      ) {
        continue;
      }
      throw err;
    }
  }
  throw new PythonUnavailableError(
    `Python not found in PATH (${lastError instanceof Error ? lastError.message : 'unavailable'})`
  );
}

// ============================================================================
// Pure-TypeScript Fallback (used ONLY if Python is not installed on local OS)
// ============================================================================
function isEmptyVal(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number' && Number.isNaN(val)) return true;
  const s = String(val).trim().toLowerCase();
  return s === '' || s === 'null' || s === 'none' || s === 'n/a' || s === 'na' || s === 'nan';
}

function parseNumberFallback(val: unknown): number | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  let s = String(val).trim();
  if (isEmptyVal(s) || s === '-') return null;
  let neg = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    neg = true;
    s = s.slice(1, -1).trim();
  }
  const isPct = s.endsWith('%');
  s = s.replace(/[$€£₹,\s%]/g, '');
  const n = Number(s);
  if (!Number.isFinite(n)) return null;
  let out = neg ? -n : n;
  if (isPct) out = out / 100;
  return Number.isFinite(out) ? out : null;
}

function parseDateFallback(val: unknown): string | null {
  if (val === null || val === undefined) return null;
  if (typeof val === 'number' && val >= 25000 && val <= 60000) {
    const dt = new Date(Date.UTC(1899, 11, 30) + Math.floor(val) * 86400000);
    if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  }
  const s = String(val).trim();
  if (isEmptyVal(s)) return null;
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime()) && parsed.getUTCFullYear() >= 1990 && parsed.getUTCFullYear() <= 2100) {
    return parsed.toISOString().slice(0, 10);
  }
  return null;
}

function normalizeTextFallback(val: unknown, fallback = 'Unknown'): string {
  if (isEmptyVal(val)) return fallback;
  return String(val).trim().replace(/\s+/g, ' ');
}

function standardizeCategoryFallback(val: unknown): string {
  const cleaned = normalizeTextFallback(val, 'Uncategorized');
  if (cleaned === cleaned.toUpperCase() || cleaned === cleaned.toLowerCase()) {
    return cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase());
  }
  return cleaned;
}

function iqrBoundsFallback(values: number[]): [number | null, number | null] {
  if (values.length < 8) return [null, null];
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = sorted[Math.floor(sorted.length / 4)];
  const q3 = sorted[Math.floor((3 * sorted.length) / 4)];
  const iqr = q3 - q1;
  if (iqr <= 0) return [null, null];
  return [q1 - 3 * iqr, q3 + 3 * iqr];
}

function simpleHashCode(str: string): number {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (h * 31 + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function profileDatasetFallback(
  rows: Record<string, unknown>[],
  mapping: Record<string, string>
): DataQualityReport {
  const totalRecords = rows.length;
  if (totalRecords === 0) {
    return {
      totalRecords: 0,
      validRecords: 0,
      invalidRecords: 0,
      missingValues: 0,
      duplicateRecords: 0,
      outlierCount: 0,
      emptyRows: 0,
      dateParseIssues: 0,
      negativeValueIssues: 0,
      categoryInconsistencies: 0,
      completenessScore: 0,
      columnStats: [],
      proposedActions: [],
      finalCleanedRecords: 0,
      engine: FALLBACK_ENGINE,
    };
  }

  const columns = Object.keys(rows[0]);
  let emptyRows = 0;
  let missingValues = 0;
  const colMissing: Record<string, number> = {};
  const colValues: Record<string, unknown[]> = {};
  for (const c of columns) {
    colMissing[c] = 0;
    colValues[c] = [];
  }

  for (const row of rows) {
    let nonEmpty = 0;
    for (const col of columns) {
      const v = row[col];
      if (isEmptyVal(v)) {
        colMissing[col]++;
        missingValues++;
      } else {
        nonEmpty++;
        colValues[col].push(v);
      }
    }
    if (nonEmpty === 0) emptyRows++;
  }

  const seenSigs = new Set<string>();
  let duplicateRecords = 0;
  let dateIssues = 0;
  let negativeIssues = 0;
  let validRecords = 0;
  let invalidRecords = 0;
  const salesValues: number[] = [];
  const categoryVariants = new Map<string, Set<string>>();

  for (const row of rows) {
    if (columns.every((c) => isEmptyVal(row[c]))) {
      invalidRecords++;
      continue;
    }
    const sig =
      mapping.order_id && mapping.product_name
        ? [
            String(row[mapping.order_id] ?? '').trim().toLowerCase(),
            String(row[mapping.product_name] ?? '').trim().toLowerCase(),
            mapping.order_date ? String(row[mapping.order_date] ?? '').trim() : '',
            mapping.sales ? String(row[mapping.sales] ?? '').trim() : '',
            mapping.quantity ? String(row[mapping.quantity] ?? '').trim() : '',
          ].join('|')
        : columns.map((c) => String(row[c] ?? '').trim().toLowerCase()).join('|');

    if (seenSigs.has(sig)) duplicateRecords++;
    else seenSigs.add(sig);

    let rowInvalid = false;
    if (mapping.order_date && !parseDateFallback(row[mapping.order_date])) {
      dateIssues++;
      rowInvalid = true;
    }
    if (mapping.sales) {
      const sv = parseNumberFallback(row[mapping.sales]);
      if (sv === null || sv < 0) {
        if (sv !== null && sv < 0) negativeIssues++;
        rowInvalid = true;
      } else {
        salesValues.push(sv);
      }
    }
    if (mapping.quantity) {
      const qv = parseNumberFallback(row[mapping.quantity]);
      if (qv !== null && qv <= 0) negativeIssues++;
    }
    if (mapping.category && !isEmptyVal(row[mapping.category])) {
      const rawCat = String(row[mapping.category]);
      const key = rawCat.trim().replace(/\s+/g, ' ').toLowerCase();
      if (!categoryVariants.has(key)) categoryVariants.set(key, new Set());
      categoryVariants.get(key)!.add(rawCat);
    }

    if (rowInvalid) invalidRecords++;
    else validRecords++;
  }

  const [lowB, highB] = iqrBoundsFallback(salesValues);
  const outlierCount =
    lowB !== null && highB !== null
      ? salesValues.filter((v) => v < lowB || v > highB).length
      : 0;
  let categoryInconsistencies = 0;
  for (const variants of categoryVariants.values()) {
    if (variants.size > 1) categoryInconsistencies++;
  }

  const totalCells = Math.max(1, totalRecords * columns.length);
  const completenessScore = Math.round(((totalCells - missingValues) / totalCells) * 1000) / 10;

  const columnStats = columns.map((col) => {
    const vals = colValues[col];
    const sample = vals.slice(0, 4).map(String);
    const probe = vals.slice(0, 50);
    const denom = Math.max(1, probe.length);
    const numHits = probe.filter((v) => parseNumberFallback(v) !== null).length;
    const dateHits = probe.filter((v) => parseDateFallback(v) !== null).length;
    let inferredType: 'numeric' | 'date' | 'text' = 'text';
    if (dateHits / denom >= 0.7 && numHits / denom < 0.9) inferredType = 'date';
    else if (numHits / denom >= 0.7) inferredType = 'numeric';
    return {
      column: col,
      inferredType,
      missingCount: colMissing[col],
      uniqueCount: new Set(vals.map((v) => String(v).trim())).size,
      sampleValues: sample,
    };
  });

  const proposedActions: CleaningAction[] = [
    {
      id: 'remove_empty_rows',
      type: 'Empty Row Removal',
      description: 'Remove completely empty rows with no populated fields.',
      affectedCount: emptyRows,
      severity: emptyRows > 0 ? 'warning' : 'info',
      enabled: true,
    },
    {
      id: 'remove_duplicates',
      type: 'Duplicate Deduplication',
      description: 'Remove duplicate order line items based on Order ID, Product, Date, Sales, and Quantity.',
      affectedCount: duplicateRecords,
      severity: duplicateRecords > 0 ? 'critical' : 'info',
      enabled: true,
    },
    {
      id: 'standardize_dates',
      type: 'Date Standardization',
      description: 'Normalize all order dates to ISO YYYY-MM-DD format and remove rows with unparseable dates.',
      affectedCount: dateIssues,
      severity: dateIssues > 0 ? 'critical' : 'info',
      enabled: true,
    },
    {
      id: 'clean_numerics',
      type: 'Numerical Coercion & Validation',
      description: 'Strip currency symbols, coerce numbers, convert percentage discounts to decimals, and resolve negative/invalid quantities.',
      affectedCount: negativeIssues,
      severity: negativeIssues > 0 ? 'warning' : 'info',
      enabled: true,
    },
    {
      id: 'standardize_categories',
      type: 'Category & Text Standardization',
      description: 'Trim extra whitespace and unify inconsistent casing across categories, regions, and product names.',
      affectedCount: categoryInconsistencies,
      severity: categoryInconsistencies > 0 ? 'warning' : 'info',
      enabled: true,
    },
    {
      id: 'handle_missing',
      type: 'Missing Value Imputation',
      description: "Fill missing optional text fields with 'Uncategorized'/'Unknown' and default missing discounts to 0.",
      affectedCount: missingValues,
      severity: missingValues > 0 ? 'warning' : 'info',
      enabled: true,
    },
    {
      id: 'cap_outliers',
      type: 'Statistical Outlier Capping (3x IQR)',
      description: 'Cap extreme sales anomalies beyond 3x interquartile range (disabled by default to preserve genuine high-value enterprise orders).',
      affectedCount: outlierCount,
      severity: 'info',
      enabled: false,
    },
  ];

  return {
    totalRecords,
    validRecords,
    invalidRecords,
    missingValues,
    duplicateRecords,
    outlierCount,
    emptyRows,
    dateParseIssues: dateIssues,
    negativeValueIssues: negativeIssues,
    categoryInconsistencies,
    completenessScore,
    columnStats,
    proposedActions,
    finalCleanedRecords: Math.max(0, totalRecords - emptyRows - duplicateRecords - dateIssues),
    engine: FALLBACK_ENGINE,
  };
}

function cleanDatasetFallback(
  rows: Record<string, unknown>[],
  mapping: Record<string, string>,
  enabledActions: string[]
) {
  const enabled = new Set(enabledActions || []);
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
  const allSales: number[] = [];
  if (mapping.sales) {
    for (const r of rows) {
      const sv = parseNumberFallback(r[mapping.sales]);
      if (sv !== null && sv >= 0) allSales.push(sv);
    }
  }
  const [, highCap] = iqrBoundsFallback(allSales);

  const cleaned: CleanedRowStandard[] = [];
  const seenSigs = new Set<string>();
  const logCounts: Record<string, number> = {};
  const todayIso = new Date().toISOString().slice(0, 10);

  for (let idx = 0; idx < rows.length; idx++) {
    const row = rows[idx];
    if (enabled.has('remove_empty_rows') && columns.every((c) => isEmptyVal(row[c]))) {
      logCounts.remove_empty_rows = (logCounts.remove_empty_rows || 0) + 1;
      continue;
    }
    if (enabled.has('remove_duplicates')) {
      const sig =
        mapping.order_id && mapping.product_name
          ? [
              String(row[mapping.order_id] ?? '').trim().toLowerCase(),
              String(row[mapping.product_name] ?? '').trim().toLowerCase(),
              mapping.order_date ? String(row[mapping.order_date] ?? '').trim() : '',
              mapping.sales ? String(row[mapping.sales] ?? '').trim() : '',
              mapping.quantity ? String(row[mapping.quantity] ?? '').trim() : '',
            ].join('|')
          : columns.map((c) => String(row[c] ?? '').trim().toLowerCase()).join('|');
      if (seenSigs.has(sig)) {
        logCounts.remove_duplicates = (logCounts.remove_duplicates || 0) + 1;
        continue;
      }
      seenSigs.add(sig);
    }

    let parsedDate = mapping.order_date ? parseDateFallback(row[mapping.order_date]) : null;
    if (mapping.order_date && !parsedDate) {
      if (enabled.has('standardize_dates')) {
        logCounts.standardize_dates = (logCounts.standardize_dates || 0) + 1;
        continue;
      }
      parsedDate = todayIso;
    } else if (!parsedDate) {
      parsedDate = todayIso;
    }

    let salesVal = mapping.sales ? parseNumberFallback(row[mapping.sales]) : null;
    let qtyVal = mapping.quantity ? parseNumberFallback(row[mapping.quantity]) : 1;
    const unitPriceVal = mapping.unit_price ? parseNumberFallback(row[mapping.unit_price]) : null;
    if (salesVal === null && unitPriceVal !== null && qtyVal !== null) {
      salesVal = unitPriceVal * qtyVal;
    }
    if (salesVal === null) {
      logCounts.clean_numerics = (logCounts.clean_numerics || 0) + 1;
      continue;
    }

    if (enabled.has('clean_numerics')) {
      if (salesVal < 0) {
        logCounts.clean_numerics = (logCounts.clean_numerics || 0) + 1;
        salesVal = Math.abs(salesVal);
      }
      if (qtyVal === null || qtyVal <= 0) {
        logCounts.clean_numerics = (logCounts.clean_numerics || 0) + 1;
        qtyVal = 1;
      }
    } else {
      qtyVal = qtyVal !== null && qtyVal > 0 ? qtyVal : 1;
    }
    const qtyInt = Math.max(1, Math.round(qtyVal));

    if (enabled.has('cap_outliers') && highCap !== null && salesVal > highCap) {
      salesVal = Math.round(highCap * 100) / 100;
      logCounts.cap_outliers = (logCounts.cap_outliers || 0) + 1;
    }

    let discountVal = mapping.discount ? parseNumberFallback(row[mapping.discount]) : 0;
    if (discountVal === null) {
      discountVal = 0;
      logCounts.handle_missing = (logCounts.handle_missing || 0) + 1;
    } else if (discountVal > 1 && discountVal <= 100) {
      discountVal = discountVal / 100;
    }
    discountVal = Math.max(0, Math.min(0.95, discountVal));

    let profitVal = mapping.profit ? parseNumberFallback(row[mapping.profit]) : null;
    let costVal = mapping.cost ? parseNumberFallback(row[mapping.cost]) : null;
    if (profitVal === null && costVal !== null) profitVal = salesVal - costVal;
    else if (profitVal === null) profitVal = 0;
    if (costVal === null) costVal = Math.max(0, salesVal - profitVal);

    const computedUnitPrice = unitPriceVal !== null && unitPriceVal > 0 ? unitPriceVal : salesVal / qtyInt;
    const rawCat = mapping.category ? row[mapping.category] : null;
    const catStr = enabled.has('standardize_categories')
      ? standardizeCategoryFallback(rawCat)
      : normalizeTextFallback(rawCat, 'Uncategorized');
    if (enabled.has('standardize_categories') && rawCat != null && String(rawCat) !== catStr) {
      logCounts.standardize_categories = (logCounts.standardize_categories || 0) + 1;
    }
    const subStr = enabled.has('standardize_categories')
      ? mapping.sub_category
        ? standardizeCategoryFallback(row[mapping.sub_category])
        : 'General'
      : normalizeTextFallback(mapping.sub_category ? row[mapping.sub_category] : null, 'General');
    const regStr = enabled.has('standardize_categories')
      ? mapping.region
        ? standardizeCategoryFallback(row[mapping.region])
        : 'Unassigned'
      : normalizeTextFallback(mapping.region ? row[mapping.region] : null, 'Unassigned');
    const prodStr = normalizeTextFallback(mapping.product_name ? row[mapping.product_name] : null, `Product ${idx + 1}`);
    const orderCode = normalizeTextFallback(mapping.order_id ? row[mapping.order_id] : null, `ORD-${idx + 1001}`);
    const skuStr = normalizeTextFallback(
      mapping.sku ? row[mapping.sku] : null,
      `SKU-${(simpleHashCode(prodStr) % 90000) + 10000}`
    );
    let custName = normalizeTextFallback(mapping.customer_name ? row[mapping.customer_name] : null, '');
    let custCode = normalizeTextFallback(mapping.customer_id ? row[mapping.customer_id] : null, '');
    if (!custCode && custName) custCode = `CUST-${(simpleHashCode(custName.toLowerCase()) % 90000) + 10000}`;
    else if (custCode && !custName) custName = `Customer ${custCode}`;

    cleaned.push({
      order_id: orderCode,
      order_date: parsedDate,
      ship_date: mapping.ship_date ? parseDateFallback(row[mapping.ship_date]) || '' : '',
      ship_mode: normalizeTextFallback(mapping.ship_mode ? row[mapping.ship_mode] : null, 'Standard'),
      product_name: prodStr,
      sku: skuStr,
      category: catStr,
      sub_category: subStr,
      quantity: qtyInt,
      unit_price: Math.round(computedUnitPrice * 100) / 100,
      sales: Math.round(salesVal * 100) / 100,
      discount: Math.round(discountVal * 10000) / 10000,
      profit: Math.round(profitVal * 100) / 100,
      cost: Math.round(costVal * 100) / 100,
      customer_id: custCode,
      customer_name: custName,
      segment: mapping.segment ? standardizeCategoryFallback(row[mapping.segment]) : 'Consumer',
      region: regStr,
      country: normalizeTextFallback(mapping.country ? row[mapping.country] : null, 'United States'),
      state: normalizeTextFallback(mapping.state ? row[mapping.state] : null, 'Unknown'),
      city: normalizeTextFallback(mapping.city ? row[mapping.city] : null, 'Unknown'),
      payment_method: normalizeTextFallback(mapping.payment_method ? row[mapping.payment_method] : null, 'Card'),
      status: mapping.status ? standardizeCategoryFallback(row[mapping.status]) : 'Completed',
    });
  }

  const profileBefore = profileDatasetFallback(rows, mapping);
  profileBefore.finalCleanedRecords = cleaned.length;
  const cleaningLog = profileBefore.proposedActions.map((act) => ({
    ...act,
    enabled: enabled.has(act.id),
    affectedCount: logCounts[act.id] ?? (enabled.has(act.id) ? act.affectedCount : 0),
  }));

  return {
    cleanedRows: cleaned,
    qualityReport: profileBefore,
    cleaningLog,
    engine: FALLBACK_ENGINE,
  };
}

function analyzeMetricsFallback(
  items: Array<{
    orderId: number;
    orderCode?: string;
    productName: string;
    sales: number;
    profit: number;
    discount: number;
  }>
): PythonStatsResult {
  if (!items.length) {
    return {
      engine: FALLBACK_ENGINE,
      revenueStdDev: 0,
      profitStdDev: 0,
      discountProfitCorrelation: null,
      medianOrderValue: 0,
      p90OrderValue: 0,
      lossMakingProductCount: 0,
    };
  }
  const orderTotals = new Map<string, number>();
  const prodProfits = new Map<string, number>();
  const discounts: number[] = [];
  const margins: number[] = [];
  const salesList: number[] = [];
  const profitList: number[] = [];

  for (const it of items) {
    const s = Number(it.sales || 0);
    const p = Number(it.profit || 0);
    const d = Number(it.discount || 0);
    salesList.push(s);
    profitList.push(p);
    const oc = String(it.orderCode ?? it.orderId ?? '');
    orderTotals.set(oc, (orderTotals.get(oc) || 0) + s);
    prodProfits.set(it.productName || 'Unknown', (prodProfits.get(it.productName || 'Unknown') || 0) + p);
    if (s > 0) {
      discounts.push(d);
      margins.push(p / s);
    }
  }

  const pstdev = (arr: number[]) => {
    if (arr.length <= 1) return 0;
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    const variance = arr.reduce((a, b) => a + (b - mean) ** 2, 0) / arr.length;
    return Math.round(Math.sqrt(variance) * 100) / 100;
  };
  const orderVals = [...orderTotals.values()].sort((a, b) => a - b);
  const mid = Math.floor(orderVals.length / 2);
  const medianOV =
    orderVals.length % 2 === 0
      ? (orderVals[mid - 1] + orderVals[mid]) / 2
      : orderVals[mid];
  const p90Idx = Math.min(orderVals.length - 1, Math.floor(orderVals.length * 0.9));

  let corr: number | null = null;
  if (discounts.length >= 3) {
    const meanD = discounts.reduce((a, b) => a + b, 0) / discounts.length;
    const meanM = margins.reduce((a, b) => a + b, 0) / margins.length;
    let num = 0;
    let denD = 0;
    let denM = 0;
    for (let i = 0; i < discounts.length; i++) {
      const dd = discounts[i] - meanD;
      const dm = margins[i] - meanM;
      num += dd * dm;
      denD += dd * dd;
      denM += dm * dm;
    }
    if (denD > 0 && denM > 0) {
      corr = Math.round((num / (Math.sqrt(denD) * Math.sqrt(denM))) * 1000) / 1000;
    }
  }

  let lossMakingProductCount = 0;
  for (const p of prodProfits.values()) {
    if (p < 0) lossMakingProductCount++;
  }

  return {
    engine: FALLBACK_ENGINE,
    revenueStdDev: pstdev(salesList),
    profitStdDev: pstdev(profitList),
    discountProfitCorrelation: corr,
    medianOrderValue: Math.round(medianOV * 100) / 100,
    p90OrderValue: Math.round(orderVals[p90Idx] * 100) / 100,
    lossMakingProductCount,
  };
}

export async function profileDatasetPython(
  rows: Record<string, unknown>[],
  mapping: Record<string, string>
): Promise<DataQualityReport> {
  try {
    return await runPythonEngine<DataQualityReport>({
      command: 'profile',
      rows,
      mapping,
    });
  } catch (err) {
    if (err instanceof PythonUnavailableError) {
      return profileDatasetFallback(rows, mapping);
    }
    throw err;
  }
}

export interface CleanedRowStandard {
  order_id: string;
  order_date: string;
  ship_date: string;
  ship_mode: string;
  product_name: string;
  sku: string;
  category: string;
  sub_category: string;
  quantity: number;
  unit_price: number;
  sales: number;
  discount: number;
  profit: number;
  cost: number;
  customer_id: string;
  customer_name: string;
  segment: string;
  region: string;
  country: string;
  state: string;
  city: string;
  payment_method: string;
  status: string;
}

export async function cleanDatasetPython(
  rows: Record<string, unknown>[],
  mapping: Record<string, string>,
  enabledActions: string[]
): Promise<{
  cleanedRows: CleanedRowStandard[];
  qualityReport: DataQualityReport;
  cleaningLog: CleaningAction[];
  engine: string;
}> {
  try {
    return await runPythonEngine({
      command: 'clean',
      rows,
      mapping,
      enabledActions,
    });
  } catch (err) {
    if (err instanceof PythonUnavailableError) {
      return cleanDatasetFallback(rows, mapping, enabledActions);
    }
    throw err;
  }
}

export interface PythonStatsResult {
  engine: string;
  revenueStdDev: number;
  profitStdDev: number;
  discountProfitCorrelation: number | null;
  medianOrderValue: number;
  p90OrderValue: number;
  lossMakingProductCount: number;
}

export async function analyzeMetricsPython(
  items: Array<{
    orderId: number;
    orderCode?: string;
    productName: string;
    sales: number;
    profit: number;
    discount: number;
  }>
): Promise<PythonStatsResult> {
  try {
    return await runPythonEngine<PythonStatsResult>({
      command: 'analyze',
      items,
    });
  } catch (err) {
    if (err instanceof PythonUnavailableError) {
      return analyzeMetricsFallback(items);
    }
    throw err;
  }
}
