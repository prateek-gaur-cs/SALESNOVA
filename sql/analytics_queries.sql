-- SALESNOVA Analytical SQL Script Library
-- Demonstrates SELECT, WHERE, GROUP BY, ORDER BY, HAVING, JOIN, LEFT JOIN,
-- Aggregate functions, Subqueries, CASE WHEN, CTEs, and Window Functions.

-- 1. Monthly Revenue, Profit & MoM Growth (CTE + Window Function LAG)
WITH monthly_perf AS (
  SELECT
    SUBSTRING(order_date, 1, 7) AS sales_month,
    COUNT(DISTINCT order_id) AS total_orders,
    ROUND(SUM(sales)::numeric, 2) AS revenue,
    ROUND(SUM(profit)::numeric, 2) AS profit
  FROM order_items
  WHERE business_id = :business_id AND dataset_id = :dataset_id
  GROUP BY SUBSTRING(order_date, 1, 7)
)
SELECT
  sales_month,
  total_orders,
  revenue,
  profit,
  ROUND((profit / NULLIF(revenue, 0)) * 100, 2) AS margin_pct,
  ROUND(
    ((revenue - LAG(revenue) OVER (ORDER BY sales_month))
      / NULLIF(LAG(revenue) OVER (ORDER BY sales_month), 0)) * 100,
    2
  ) AS mom_growth_pct
FROM monthly_perf
ORDER BY sales_month;

-- 2. Top Products Ranked Within Each Category (JOIN + Window RANK)
WITH prod_agg AS (
  SELECT
    c.name AS category,
    p.product_name,
    SUM(oi.quantity) AS units_sold,
    ROUND(SUM(oi.sales)::numeric, 2) AS revenue,
    ROUND(SUM(oi.profit)::numeric, 2) AS profit
  FROM order_items oi
  JOIN products p ON p.id = oi.product_id
  LEFT JOIN categories c ON c.id = oi.category_id
  WHERE oi.business_id = :business_id AND oi.dataset_id = :dataset_id
  GROUP BY c.name, p.product_name
)
SELECT
  category,
  product_name,
  units_sold,
  revenue,
  profit,
  RANK() OVER (PARTITION BY category ORDER BY revenue DESC) AS category_rank
FROM prod_agg
ORDER BY category, category_rank;

-- 3. Discount Impact Bands (CASE WHEN + GROUP BY)
SELECT
  CASE
    WHEN discount = 0 THEN 'No Discount (0%)'
    WHEN discount <= 0.10 THEN 'Low (1-10%)'
    WHEN discount <= 0.25 THEN 'Medium (11-25%)'
    ELSE 'High (>25%)'
  END AS discount_band,
  COUNT(*) AS line_items,
  ROUND(SUM(sales)::numeric, 2) AS total_sales,
  ROUND(SUM(profit)::numeric, 2) AS total_profit,
  ROUND((SUM(profit) / NULLIF(SUM(sales), 0)) * 100, 2) AS margin_pct
FROM order_items
WHERE business_id = :business_id AND dataset_id = :dataset_id
GROUP BY 1
ORDER BY margin_pct DESC;

-- 4. High-Value Repeat Customers (HAVING + Subquery Benchmark)
SELECT
  cu.customer_name,
  cu.segment,
  COUNT(DISTINCT o.id) AS order_count,
  ROUND(SUM(o.total_sales)::numeric, 2) AS lifetime_spend,
  ROUND(SUM(o.total_profit)::numeric, 2) AS lifetime_profit
FROM orders o
JOIN customers cu ON cu.id = o.customer_id
WHERE o.business_id = :business_id AND o.dataset_id = :dataset_id
GROUP BY cu.customer_name, cu.segment
HAVING COUNT(DISTINCT o.id) >= 2
   AND SUM(o.total_sales) > (
     SELECT AVG(total_sales) FROM orders
     WHERE business_id = :business_id AND dataset_id = :dataset_id
   )
ORDER BY lifetime_spend DESC;
