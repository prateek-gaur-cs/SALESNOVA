import { pool } from '../db/index.ts';
import type { SqlPreset, SqlQueryResult } from '../types/salesnova.ts';

export const SQL_PRESETS: SqlPreset[] = [
  {
    id: 'monthly_mom_growth',
    title: 'Monthly Revenue & MoM Growth',
    category: 'Revenue Trends',
    businessQuestion: 'How are monthly revenue, profit margin, and month-over-month growth trending?',
    sql: `WITH monthly_perf AS (
  SELECT
    SUBSTRING(order_date, 1, 7) AS sales_month,
    COUNT(DISTINCT order_id) AS total_orders,
    SUM(quantity) AS units_sold,
    ROUND(SUM(sales)::numeric, 2) AS revenue,
    ROUND(SUM(profit)::numeric, 2) AS profit
  FROM order_items
  GROUP BY SUBSTRING(order_date, 1, 7)
)
SELECT
  sales_month,
  total_orders,
  units_sold,
  revenue,
  profit,
  ROUND((profit / NULLIF(revenue, 0)) * 100, 1) AS margin_pct,
  ROUND(
    ((revenue - LAG(revenue) OVER (ORDER BY sales_month))
      / NULLIF(LAG(revenue) OVER (ORDER BY sales_month), 0)) * 100,
    1
  ) AS mom_growth_pct
FROM monthly_perf
ORDER BY sales_month ASC`,
    explanation:
      'Uses a Common Table Expression (CTE) to aggregate monthly order items, then applies the LAG() window function to compute exact month-over-month revenue growth percentages.',
    sqlConcepts: ['CTE', 'Window Function (LAG)', 'GROUP BY', 'Aggregate Functions'],
  },
  {
    id: 'top_products_per_category',
    title: 'Top Products Ranked Within Category',
    category: 'Product Intelligence',
    businessQuestion: 'Which products rank highest in revenue inside each product category?',
    sql: `WITH prod_stats AS (
  SELECT
    COALESCE(c.name, 'Uncategorized') AS category,
    p.product_name,
    SUM(oi.quantity) AS units_sold,
    ROUND(SUM(oi.sales)::numeric, 2) AS revenue,
    ROUND(SUM(oi.profit)::numeric, 2) AS profit
  FROM order_items oi
  JOIN products p ON p.id = oi.product_id
  LEFT JOIN categories c ON c.id = oi.category_id
  GROUP BY COALESCE(c.name, 'Uncategorized'), p.product_name
)
SELECT
  category,
  RANK() OVER (PARTITION BY category ORDER BY revenue DESC) AS rank_in_category,
  product_name,
  units_sold,
  revenue,
  profit,
  ROUND((profit / NULLIF(revenue, 0)) * 100, 1) AS margin_pct
FROM prod_stats
ORDER BY category ASC, rank_in_category ASC`,
    explanation:
      'Joins order_items with products and LEFT JOINs categories, then partitions by category using RANK() OVER to rank products from highest to lowest revenue.',
    sqlConcepts: ['JOIN', 'LEFT JOIN', 'CTE', 'Window Function (RANK)'],
  },
  {
    id: 'discount_margin_impact',
    title: 'Discount Sensitivity & Margin Erosion',
    category: 'Profitability',
    businessQuestion: 'How do different discount tiers impact total revenue and profit margins?',
    sql: `SELECT
  CASE
    WHEN discount = 0 THEN 'No Discount (0%)'
    WHEN discount <= 0.10 THEN 'Low (1% - 10%)'
    WHEN discount <= 0.25 THEN 'Medium (11% - 25%)'
    ELSE 'High (>25%)'
  END AS discount_band,
  COUNT(DISTINCT order_id) AS orders,
  SUM(quantity) AS units_sold,
  ROUND(SUM(sales)::numeric, 2) AS total_revenue,
  ROUND(SUM(profit)::numeric, 2) AS total_profit,
  ROUND((SUM(profit) / NULLIF(SUM(sales), 0)) * 100, 1) AS profit_margin_pct
FROM order_items
GROUP BY 1
ORDER BY profit_margin_pct DESC`,
    explanation:
      'Uses CASE WHEN bucketing to segment line items by discount depth and compare resulting profit margins across promotional bands.',
    sqlConcepts: ['CASE WHEN', 'GROUP BY', 'ORDER BY', 'Aggregate Functions'],
  },
  {
    id: 'loss_making_products',
    title: 'Loss-Making & Low-Margin SKUs',
    category: 'Profitability',
    businessQuestion: 'Which products generate negative profit or margins below 12% and need pricing review?',
    sql: `SELECT
  p.sku,
  p.product_name,
  COALESCE(c.name, 'Uncategorized') AS category,
  SUM(oi.quantity) AS units_sold,
  ROUND(AVG(oi.discount * 100)::numeric, 1) AS avg_discount_pct,
  ROUND(SUM(oi.sales)::numeric, 2) AS revenue,
  ROUND(SUM(oi.profit)::numeric, 2) AS profit,
  ROUND((SUM(oi.profit) / NULLIF(SUM(oi.sales), 0)) * 100, 1) AS margin_pct
FROM order_items oi
JOIN products p ON p.id = oi.product_id
LEFT JOIN categories c ON c.id = oi.category_id
GROUP BY p.sku, p.product_name, COALESCE(c.name, 'Uncategorized')
HAVING (SUM(oi.profit) / NULLIF(SUM(oi.sales), 0)) < 0.12
ORDER BY profit ASC`,
    explanation:
      'Applies HAVING on aggregated product margins to isolate loss-making or margin-compressed SKUs along with their average discount rate.',
    sqlConcepts: ['JOIN', 'LEFT JOIN', 'GROUP BY', 'HAVING'],
  },
  {
    id: 'high_value_repeat_customers',
    title: 'High-Value Repeat Customers (Above Avg)',
    category: 'Customer Analytics',
    businessQuestion: 'Which repeat customers spend more than the average customer lifetime spend?',
    sql: `SELECT
  cu.customer_code,
  cu.customer_name,
  cu.segment,
  COUNT(DISTINCT o.id) AS total_orders,
  ROUND(SUM(o.total_sales)::numeric, 2) AS lifetime_spend,
  ROUND(SUM(o.total_profit)::numeric, 2) AS lifetime_profit,
  ROUND(AVG(o.total_sales)::numeric, 2) AS avg_order_value
FROM orders o
JOIN customers cu ON cu.id = o.customer_id
GROUP BY cu.customer_code, cu.customer_name, cu.segment
HAVING COUNT(DISTINCT o.id) >= 2
  AND SUM(o.total_sales) > (
    SELECT AVG(cust_total)
    FROM (
      SELECT SUM(total_sales) AS cust_total
      FROM orders
      WHERE customer_id IS NOT NULL
      GROUP BY customer_id
    ) sub
  )
ORDER BY lifetime_spend DESC
LIMIT 25`,
    explanation:
      'Combines JOIN, HAVING, and a scalar Subquery calculating the average customer lifetime value to highlight high-value repeat accounts.',
    sqlConcepts: ['JOIN', 'Subquery', 'HAVING', 'Aggregate Functions'],
  },
  {
    id: 'regional_contribution_share',
    title: 'Regional Revenue Contribution & Cumulative Share',
    category: 'Regional Analytics',
    businessQuestion: 'What percentage of total business revenue and profit does each region contribute?',
    sql: `WITH reg_totals AS (
  SELECT
    r.region_name,
    COUNT(DISTINCT oi.order_id) AS orders,
    COUNT(DISTINCT oi.customer_id) AS customers,
    ROUND(SUM(oi.sales)::numeric, 2) AS revenue,
    ROUND(SUM(oi.profit)::numeric, 2) AS profit
  FROM order_items oi
  JOIN regions r ON r.id = oi.region_id
  GROUP BY r.region_name
)
SELECT
  region_name,
  orders,
  customers,
  revenue,
  profit,
  ROUND((profit / NULLIF(revenue, 0)) * 100, 1) AS margin_pct,
  ROUND((revenue / NULLIF(SUM(revenue) OVER (), 0)) * 100, 1) AS revenue_share_pct
FROM reg_totals
ORDER BY revenue DESC`,
    explanation:
      'Uses SUM(revenue) OVER () window aggregation inside a CTE to compute exact regional revenue contribution shares.',
    sqlConcepts: ['CTE', 'JOIN', 'Window Function (SUM OVER)'],
  },
  {
    id: 'top_cities_performance',
    title: 'Top 15 Cities by Sales & Margin',
    category: 'Regional Analytics',
    businessQuestion: 'Which cities drive the strongest sales volume and profit margin?',
    sql: `SELECT
  r.city,
  r.state,
  r.region_name AS region,
  COUNT(DISTINCT o.id) AS total_orders,
  ROUND(SUM(o.total_sales)::numeric, 2) AS revenue,
  ROUND(SUM(o.total_profit)::numeric, 2) AS profit,
  ROUND((SUM(o.total_profit) / NULLIF(SUM(o.total_sales), 0)) * 100, 1) AS margin_pct
FROM orders o
JOIN regions r ON r.id = o.region_id
WHERE r.city <> 'Unknown'
GROUP BY r.city, r.state, r.region_name
ORDER BY revenue DESC
LIMIT 15`,
    explanation:
      'Filters out unknown cities with WHERE, joins orders with regions, and ranks the top 15 metropolitan markets by total sales.',
    sqlConcepts: ['SELECT', 'WHERE', 'JOIN', 'GROUP BY', 'ORDER BY'],
  },
  {
    id: 'payment_method_mix',
    title: 'Payment Method & Fulfillment Mix',
    category: 'Operations',
    businessQuestion: 'Which payment methods and shipping modes generate the highest average order value?',
    sql: `SELECT
  payment_method,
  ship_mode,
  COUNT(*) AS order_count,
  ROUND(SUM(total_sales)::numeric, 2) AS total_revenue,
  ROUND(AVG(total_sales)::numeric, 2) AS avg_order_value,
  ROUND(SUM(total_profit)::numeric, 2) AS total_profit
FROM orders
GROUP BY payment_method, ship_mode
HAVING COUNT(*) >= 3
ORDER BY total_revenue DESC`,
    explanation:
      'Groups orders by payment method and shipping mode with a HAVING frequency threshold to evaluate operational checkout patterns.',
    sqlConcepts: ['GROUP BY', 'HAVING', 'Aggregate Functions', 'ORDER BY'],
  },
];

const FORBIDDEN_PATTERNS = [
  /;/,
  /--/,
  /\/\*/,
  /\b(insert|update|delete|drop|alter|truncate|create|grant|revoke|copy|execute|call|vacuum|analyze|set|do|replace|merge|lock|explain)\b/i,
  /\b(pg_catalog|pg_sleep|pg_read_file|pg_ls_dir|information_schema|public\.)\b/i,
  /\b(users|businesses|datasets)\b/i,
];

export function validateReadOnlySql(rawSql: string): string {
  const trimmed = rawSql.trim().replace(/;+\s*$/, '');
  if (!trimmed) {
    throw new Error('SQL query cannot be empty.');
  }
  if (trimmed.length > 4000) {
    throw new Error('SQL query exceeds the 4,000-character safety limit.');
  }
  if (!/^(select|with)\b/i.test(trimmed)) {
    throw new Error('Only read-only SELECT and WITH (CTE) analytical queries are permitted.');
  }
  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(trimmed)) {
      throw new Error(
        'Query blocked by read-only security policy. Only analytical SELECT/WITH queries against your dataset tables (orders, order_items, products, categories, customers, regions) are allowed.'
      );
    }
  }
  return trimmed;
}

export async function executeScopedAnalyticsSql(
  businessId: number,
  datasetId: number,
  rawSql: string
): Promise<SqlQueryResult> {
  const safeSql = validateReadOnlySql(rawSql);

  // Business-isolated CTE shadowing ensures the query can ONLY read rows belonging to
  // (business_id = $1 AND dataset_id = $2), regardless of user WHERE clauses.
  const scopedCtes = `
    orders AS (SELECT id, order_code, order_date, ship_date, ship_mode, customer_id, region_id, payment_method, status, total_sales, total_profit, total_discount, total_quantity FROM public.orders WHERE business_id = $1 AND dataset_id = $2),
    order_items AS (SELECT id, order_id, product_id, category_id, region_id, customer_id, order_date, quantity, unit_price, sales, discount, profit, cost FROM public.order_items WHERE business_id = $1 AND dataset_id = $2),
    products AS (SELECT id, sku, product_name, category_id, unit_price, unit_cost FROM public.products WHERE business_id = $1 AND dataset_id = $2),
    categories AS (SELECT id, name, sub_category FROM public.categories WHERE business_id = $1 AND dataset_id = $2),
    customers AS (SELECT id, customer_code, customer_name, segment, email, region_id FROM public.customers WHERE business_id = $1 AND dataset_id = $2),
    regions AS (SELECT id, region_name, country, state, city FROM public.regions WHERE business_id = $1 AND dataset_id = $2)
  `;

  let wrappedSql: string;
  if (/^with\s+/i.test(safeSql)) {
    const remainder = safeSql.replace(/^with\s+/i, '');
    wrappedSql = `WITH ${scopedCtes}, ${remainder}`;
  } else {
    wrappedSql = `WITH ${scopedCtes} ${safeSql}`;
  }

  // Enforce a safe row cap on outer result
  const finalSql = `SELECT * FROM (${wrappedSql}) AS _sn_result LIMIT 250`;

  const client = await pool.connect();
  const started = Date.now();
  try {
    await client.query('BEGIN TRANSACTION READ ONLY');
    await client.query("SET LOCAL statement_timeout = '5000'");
    const result = await client.query(finalSql, [businessId, datasetId]);
    await client.query('COMMIT');

    const columns = result.fields.map((f) => f.name);
    return {
      columns,
      rows: result.rows as Record<string, unknown>[],
      rowCount: result.rows.length,
      executionMs: Date.now() - started,
      sqlExecuted: safeSql,
      engine: 'Cloud SQL (PostgreSQL) · Read-Only Isolated Sandbox',
    };
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    const pgErr = err as { message?: string };
    throw new Error(pgErr.message || 'SQL execution failed. Check column names and syntax.');
  } finally {
    client.release();
  }
}
