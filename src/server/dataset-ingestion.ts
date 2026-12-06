import Papa from 'papaparse';
import ExcelJS from 'exceljs';
import { eq } from 'drizzle-orm';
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
import { cleanDatasetPython, type CleanedRowStandard } from './python-bridge.ts';

export const STANDARD_FIELD_DEFS: Array<{
  key: string;
  label: string;
  required: boolean;
  synonyms: string[];
}> = [
  { key: 'order_id', label: 'Order ID', required: false, synonyms: ['order id', 'order_id', 'orderid', 'invoice', 'invoice_no', 'transaction id', 'transaction_id', 'order number', 'order_code'] },
  { key: 'order_date', label: 'Order Date', required: true, synonyms: ['order date', 'order_date', 'date', 'sale date', 'transaction date', 'purchase date', 'invoice date', 'created_at'] },
  { key: 'product_name', label: 'Product Name', required: true, synonyms: ['product name', 'product_name', 'product', 'item', 'item name', 'description', 'title', 'sku name'] },
  { key: 'sales', label: 'Sales / Revenue Amount', required: true, synonyms: ['sales', 'sales amount', 'revenue', 'total sales', 'amount', 'total', 'net sales', 'gross sales', 'order total', 'line total', 'price total'] },
  { key: 'quantity', label: 'Quantity Sold', required: false, synonyms: ['quantity', 'quantity sold', 'qty', 'units', 'units sold', 'count', 'volume'] },
  { key: 'profit', label: 'Profit Amount', required: false, synonyms: ['profit', 'profit amount', 'net profit', 'gross profit', 'margin amount', 'earnings'] },
  { key: 'cost', label: 'Cost / COGS', required: false, synonyms: ['cost', 'cogs', 'unit cost', 'total cost', 'cost of goods'] },
  { key: 'discount', label: 'Discount', required: false, synonyms: ['discount', 'discount rate', 'discount %', 'discount_pct', 'promo discount'] },
  { key: 'unit_price', label: 'Unit Price', required: false, synonyms: ['unit price', 'unit_price', 'price', 'selling price', 'item price'] },
  { key: 'category', label: 'Category', required: false, synonyms: ['category', 'product category', 'department', 'line', 'product line'] },
  { key: 'sub_category', label: 'Sub-Category', required: false, synonyms: ['sub-category', 'sub_category', 'subcategory', 'sub category', 'segment type'] },
  { key: 'sku', label: 'Product SKU', required: false, synonyms: ['sku', 'product id', 'product_id', 'item code', 'upc', 'barcode'] },
  { key: 'customer_id', label: 'Customer ID', required: false, synonyms: ['customer id', 'customer_id', 'cust_id', 'client id', 'buyer id'] },
  { key: 'customer_name', label: 'Customer Name', required: false, synonyms: ['customer name', 'customer_name', 'customer', 'client', 'buyer', 'buyer name'] },
  { key: 'segment', label: 'Customer Segment', required: false, synonyms: ['segment', 'customer segment', 'channel', 'tier', 'account type'] },
  { key: 'region', label: 'Region', required: false, synonyms: ['region', 'territory', 'area', 'zone', 'market'] },
  { key: 'country', label: 'Country', required: false, synonyms: ['country', 'nation', 'country/region'] },
  { key: 'state', label: 'State / Province', required: false, synonyms: ['state', 'province', 'state/province'] },
  { key: 'city', label: 'City', required: false, synonyms: ['city', 'town', 'municipality'] },
  { key: 'payment_method', label: 'Payment Method', required: false, synonyms: ['payment method', 'payment_method', 'payment', 'pay type'] },
  { key: 'status', label: 'Order Status', required: false, synonyms: ['status', 'order status', 'fulfillment status'] },
];

function normalizeExcelCell(val: ExcelJS.CellValue): unknown {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) return val.toISOString().slice(0, 10);
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined) return normalizeExcelCell(val.result as ExcelJS.CellValue);
    if ('text' in val && typeof val.text === 'string') return val.text;
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((rt) => rt.text).join('');
    }
    return String(val);
  }
  return val;
}

export async function parseUploadedFile(buffer: Buffer, filename: string): Promise<{
  rows: Record<string, unknown>[];
  columns: string[];
  fileType: 'csv' | 'xlsx';
}> {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.csv')) {
    const text = buffer.toString('utf8');
    const parsed = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: false,
      dynamicTyping: false,
    });
    const columns = (parsed.meta.fields || []).filter((c) => c && c.trim().length > 0);
    return {
      rows: parsed.data.slice(0, 15000),
      columns,
      fileType: 'csv',
    };
  }

  if (lower.endsWith('.xlsx')) {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new Error('Uploaded Excel workbook contains no sheets.');
    }
    const headerRow = sheet.getRow(1);
    const columns: string[] = [];
    headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const text = String(normalizeExcelCell(cell.value)).trim();
      if (text) columns[colNumber - 1] = text;
    });
    const cleanColumns = columns.filter((c) => Boolean(c));
    if (cleanColumns.length === 0) {
      throw new Error('Excel sheet has no header row.');
    }
    const rows: Record<string, unknown>[] = [];
    sheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
      if (rowNumber === 1 || rows.length >= 15000) return;
      const obj: Record<string, unknown> = {};
      columns.forEach((colName, idx) => {
        if (!colName) return;
        obj[colName] = normalizeExcelCell(row.getCell(idx + 1).value);
      });
      rows.push(obj);
    });
    return {
      rows,
      columns: cleanColumns,
      fileType: 'xlsx',
    };
  }

  throw new Error('Unsupported file format. Please upload a .csv or .xlsx file.');
}

export function detectColumnMetadataAndMappings(
  columns: string[],
  rows: Record<string, unknown>[]
): {
  possibleDateColumns: string[];
  numericalColumns: string[];
  suggestedMapping: Record<string, string>;
} {
  const sample = rows.slice(0, 50);
  const possibleDateColumns: string[] = [];
  const numericalColumns: string[] = [];

  for (const col of columns) {
    const nonEmpty = sample
      .map((r) => r[col])
      .filter((v) => v !== null && v !== undefined && String(v).trim() !== '');
    if (nonEmpty.length === 0) continue;

    const numMatches = nonEmpty.filter((v) => {
      const cleaned = String(v).replace(/[$€£₹,\s%()]/g, '');
      return cleaned !== '' && !Number.isNaN(Number(cleaned));
    }).length;

    const dateMatches = nonEmpty.filter((v) => {
      const s = String(v).trim();
      if (/^\d+(\.\d+)?$/.test(s)) return false;
      return /\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}/.test(s);
    }).length;

    if (dateMatches / nonEmpty.length >= 0.6) {
      possibleDateColumns.push(col);
    } else if (numMatches / nonEmpty.length >= 0.7) {
      numericalColumns.push(col);
    }
  }

  // Suggest exact/synonym column mappings — never blindly guess revenue/profit if ambiguous
  const suggestedMapping: Record<string, string> = {};
  const usedCols = new Set<string>();

  for (const field of STANDARD_FIELD_DEFS) {
    const exact = columns.find(
      (c) => !usedCols.has(c) && field.synonyms.includes(c.trim().toLowerCase())
    );
    if (exact) {
      suggestedMapping[field.key] = exact;
      usedCols.add(exact);
    }
  }

  // Secondary fuzzy pass only for unambiguous substring matches (e.g., "Total Sales ($)")
  for (const field of STANDARD_FIELD_DEFS) {
    if (suggestedMapping[field.key]) continue;
    const match = columns.find((c) => {
      if (usedCols.has(c)) return false;
      const norm = c.trim().toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
      return field.synonyms.some((syn) => norm === syn || norm.startsWith(`${syn} `));
    });
    if (match) {
      suggestedMapping[field.key] = match;
      usedCols.add(match);
    }
  }

  return {
    possibleDateColumns,
    numericalColumns,
    suggestedMapping,
  };
}

export async function ingestCleanedRowsToSql(
  businessId: number,
  datasetId: number,
  cleanedRows: CleanedRowStandard[]
): Promise<{
  ordersInserted: number;
  itemsInserted: number;
  productsInserted: number;
  customersInserted: number;
}> {
  // Clear prior normalized rows for this dataset before re-ingesting
  await db.delete(orderItems).where(eq(orderItems.datasetId, datasetId));
  await db.delete(orders).where(eq(orders.datasetId, datasetId));
  await db.delete(products).where(eq(products.datasetId, datasetId));
  await db.delete(customers).where(eq(customers.datasetId, datasetId));
  await db.delete(categories).where(eq(categories.datasetId, datasetId));
  await db.delete(regions).where(eq(regions.datasetId, datasetId));

  if (cleanedRows.length === 0) {
    return { ordersInserted: 0, itemsInserted: 0, productsInserted: 0, customersInserted: 0 };
  }

  // 1. Deduplicate & insert Categories
  const catMap = new Map<string, { name: string; subCategory: string }>();
  for (const r of cleanedRows) {
    const key = `${r.category}::${r.sub_category}`;
    if (!catMap.has(key)) {
      catMap.set(key, { name: r.category, subCategory: r.sub_category });
    }
  }
  const catRows = await db
    .insert(categories)
    .values(
      Array.from(catMap.values()).map((c) => ({
        businessId,
        datasetId,
        name: c.name,
        subCategory: c.subCategory,
      }))
    )
    .returning();
  const catIdByKey = new Map<string, number>();
  for (const c of catRows) {
    catIdByKey.set(`${c.name}::${c.subCategory}`, c.id);
  }

  // 2. Deduplicate & insert Regions
  const regMap = new Map<string, { regionName: string; country: string; state: string; city: string }>();
  for (const r of cleanedRows) {
    const key = `${r.region}::${r.country}::${r.state}::${r.city}`;
    if (!regMap.has(key)) {
      regMap.set(key, {
        regionName: r.region,
        country: r.country,
        state: r.state,
        city: r.city,
      });
    }
  }
  const regRows = await db
    .insert(regions)
    .values(
      Array.from(regMap.values()).map((reg) => ({
        businessId,
        datasetId,
        ...reg,
      }))
    )
    .returning();
  const regIdByKey = new Map<string, number>();
  for (const reg of regRows) {
    regIdByKey.set(`${reg.regionName}::${reg.country}::${reg.state}::${reg.city}`, reg.id);
  }

  // 3. Deduplicate & insert Customers (only when real customer identifiers exist)
  const custMap = new Map<
    string,
    { customerCode: string; customerName: string; segment: string; regionId: number | null }
  >();
  for (const r of cleanedRows) {
    if (!r.customer_id && !r.customer_name) continue;
    const key = r.customer_id || r.customer_name;
    if (!custMap.has(key)) {
      const regId = regIdByKey.get(`${r.region}::${r.country}::${r.state}::${r.city}`) ?? null;
      custMap.set(key, {
        customerCode: r.customer_id || key,
        customerName: r.customer_name || r.customer_id,
        segment: r.segment || 'Consumer',
        regionId: regId,
      });
    }
  }
  const custIdByKey = new Map<string, number>();
  if (custMap.size > 0) {
    const custRows = await db
      .insert(customers)
      .values(
        Array.from(custMap.values()).map((c) => ({
          businessId,
          datasetId,
          customerCode: c.customerCode,
          customerName: c.customerName,
          segment: c.segment,
          email: '',
          regionId: c.regionId,
        }))
      )
      .returning();
    for (const c of custRows) {
      custIdByKey.set(c.customerCode, c.id);
    }
  }

  // 4. Deduplicate & insert Products
  const prodMap = new Map<
    string,
    { sku: string; productName: string; categoryId: number | null; unitPrice: number; unitCost: number }
  >();
  for (const r of cleanedRows) {
    const key = `${r.sku}::${r.product_name}`;
    if (!prodMap.has(key)) {
      const catId = catIdByKey.get(`${r.category}::${r.sub_category}`) ?? null;
      prodMap.set(key, {
        sku: r.sku,
        productName: r.product_name,
        categoryId: catId,
        unitPrice: r.unit_price,
        unitCost: r.quantity > 0 ? Math.round((r.cost / r.quantity) * 100) / 100 : 0,
      });
    }
  }
  const prodRows = await db
    .insert(products)
    .values(
      Array.from(prodMap.values()).map((p) => ({
        businessId,
        datasetId,
        ...p,
      }))
    )
    .returning();
  const prodIdByKey = new Map<string, number>();
  for (const p of prodRows) {
    prodIdByKey.set(`${p.sku}::${p.productName}`, p.id);
  }

  // 5. Group line items into Orders
  const orderAgg = new Map<
    string,
    {
      orderCode: string;
      orderDate: string;
      shipDate: string;
      shipMode: string;
      customerId: number | null;
      regionId: number | null;
      paymentMethod: string;
      status: string;
      totalSales: number;
      totalProfit: number;
      totalDiscountSum: number;
      itemCount: number;
      totalQuantity: number;
    }
  >();

  for (const r of cleanedRows) {
    const regId = regIdByKey.get(`${r.region}::${r.country}::${r.state}::${r.city}`) ?? null;
    const custKey = r.customer_id || r.customer_name;
    const custId = custKey ? custIdByKey.get(custKey) ?? null : null;
    const existing = orderAgg.get(r.order_id);
    if (!existing) {
      orderAgg.set(r.order_id, {
        orderCode: r.order_id,
        orderDate: r.order_date,
        shipDate: r.ship_date,
        shipMode: r.ship_mode,
        customerId: custId,
        regionId: regId,
        paymentMethod: r.payment_method,
        status: r.status,
        totalSales: r.sales,
        totalProfit: r.profit,
        totalDiscountSum: r.discount,
        itemCount: 1,
        totalQuantity: r.quantity,
      });
    } else {
      existing.totalSales += r.sales;
      existing.totalProfit += r.profit;
      existing.totalDiscountSum += r.discount;
      existing.itemCount += 1;
      existing.totalQuantity += r.quantity;
    }
  }

  const orderValues = Array.from(orderAgg.values()).map((o) => ({
    businessId,
    datasetId,
    orderCode: o.orderCode,
    orderDate: o.orderDate,
    shipDate: o.shipDate,
    shipMode: o.shipMode,
    customerId: o.customerId,
    regionId: o.regionId,
    paymentMethod: o.paymentMethod,
    status: o.status,
    totalSales: Math.round(o.totalSales * 100) / 100,
    totalProfit: Math.round(o.totalProfit * 100) / 100,
    totalDiscount: Math.round((o.totalDiscountSum / Math.max(1, o.itemCount)) * 10000) / 10000,
    totalQuantity: o.totalQuantity,
  }));

  // Batch insert orders (chunks of 250)
  const orderIdByCode = new Map<string, number>();
  for (let i = 0; i < orderValues.length; i += 250) {
    const chunk = orderValues.slice(i, i + 250);
    const inserted = await db.insert(orders).values(chunk).returning();
    for (const o of inserted) {
      orderIdByCode.set(o.orderCode, o.id);
    }
  }

  // 6. Batch insert orderItems (chunks of 300)
  const itemValues = cleanedRows
    .map((r) => {
      const orderId = orderIdByCode.get(r.order_id);
      if (!orderId) return null;
      const prodId = prodIdByKey.get(`${r.sku}::${r.product_name}`) ?? null;
      const catId = catIdByKey.get(`${r.category}::${r.sub_category}`) ?? null;
      const regId = regIdByKey.get(`${r.region}::${r.country}::${r.state}::${r.city}`) ?? null;
      const custKey = r.customer_id || r.customer_name;
      const custId = custKey ? custIdByKey.get(custKey) ?? null : null;
      return {
        businessId,
        datasetId,
        orderId,
        productId: prodId,
        categoryId: catId,
        regionId: regId,
        customerId: custId,
        orderDate: r.order_date,
        quantity: r.quantity,
        unitPrice: r.unit_price,
        sales: r.sales,
        discount: r.discount,
        profit: r.profit,
        cost: r.cost,
      };
    })
    .filter((x): x is NonNullable<typeof x> => x !== null);

  for (let i = 0; i < itemValues.length; i += 300) {
    await db.insert(orderItems).values(itemValues.slice(i, i + 300));
  }

  return {
    ordersInserted: orderValues.length,
    itemsInserted: itemValues.length,
    productsInserted: prodRows.length,
    customersInserted: custIdByKey.size,
  };
}

export async function processAndActivateDataset(params: {
  businessId: number;
  name: string;
  originalFilename: string;
  fileType: 'csv' | 'xlsx';
  isDemo: boolean;
  rawRows: Record<string, unknown>[];
  mapping: Record<string, string>;
  enabledActions?: string[];
}) {
  const defaultActions = params.enabledActions ?? [
    'remove_empty_rows',
    'remove_duplicates',
    'standardize_dates',
    'clean_numerics',
    'standardize_categories',
    'handle_missing',
  ];

  const cleanedResult = await cleanDatasetPython(params.rawRows, params.mapping, defaultActions);
  const colCount = params.rawRows.length > 0 ? Object.keys(params.rawRows[0]).length : 0;

  const [ds] = await db
    .insert(datasets)
    .values({
      businessId: params.businessId,
      name: params.name,
      originalFilename: params.originalFilename,
      fileType: params.fileType,
      isDemo: params.isDemo,
      status: 'active',
      rowCount: cleanedResult.qualityReport.totalRecords,
      columnCount: colCount,
      validRowCount: cleanedResult.cleanedRows.length,
      invalidRowCount: cleanedResult.qualityReport.invalidRecords,
      missingValueCount: cleanedResult.qualityReport.missingValues,
      duplicateCount: cleanedResult.qualityReport.duplicateRecords,
      columnMappingJson: JSON.stringify(params.mapping),
      qualityReportJson: JSON.stringify(cleanedResult.qualityReport),
      cleaningLogJson: JSON.stringify(cleanedResult.cleaningLog),
      rawRowsJson: JSON.stringify(params.rawRows),
      cleanedRowsJson: JSON.stringify(cleanedResult.cleanedRows),
      cleanedAt: new Date(),
    })
    .returning();

  await ingestCleanedRowsToSql(params.businessId, ds.id, cleanedResult.cleanedRows);

  // Switch business active dataset to this dataset
  await db
    .update(businesses)
    .set({ activeDatasetId: ds.id, updatedAt: new Date() })
    .where(eq(businesses.id, params.businessId));

  return {
    dataset: ds,
    qualityReport: cleanedResult.qualityReport,
    cleaningLog: cleanedResult.cleaningLog,
    cleanedCount: cleanedResult.cleanedRows.length,
  };
}
