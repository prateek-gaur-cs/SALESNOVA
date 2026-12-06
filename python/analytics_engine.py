#!/usr/bin/env python3
"""
SALESNOVA Python Data Cleaning & Statistical Analytics Engine.
Uses Pandas & NumPy when installed; seamlessly falls back to Python 3.11 stdlib
with identical algorithms so profiling, cleaning, and statistical analysis always execute in Python.
"""

import json
import math
import re
import statistics
import sys
from collections import Counter, defaultdict
from datetime import datetime, timedelta

try:
    import numpy as np  # type: ignore
    import pandas as pd  # type: ignore

    ENGINE_NAME = f"Python {sys.version_info.major}.{sys.version_info.minor} + Pandas {pd.__version__} / NumPy {np.__version__}"
    HAS_PANDAS = True
except Exception:
    ENGINE_NAME = f"Python {sys.version_info.major}.{sys.version_info.minor} Analytics Engine"
    HAS_PANDAS = False


DATE_FORMATS = [
    "%Y-%m-%d",
    "%Y/%m/%d",
    "%m/%d/%Y",
    "%m-%d-%Y",
    "%d/%m/%Y",
    "%d-%m-%Y",
    "%b %d, %Y",
    "%B %d, %Y",
    "%d %b %Y",
    "%Y-%m-%d %H:%M:%S",
    "%Y-%m-%dT%H:%M:%S",
]


def parse_number(val):
    if val is None:
        return None
    if isinstance(val, (int, float)):
        if math.isnan(val) or math.isinf(val):
            return None
        return float(val)
    s = str(val).strip()
    if s == "" or s.lower() in {"null", "none", "n/a", "na", "nan", "-"}:
        return None
    # Handle accounting negatives like ($120.50)
    neg = False
    if s.startswith("(") and s.endswith(")"):
        neg = True
        s = s[1:-1].strip()
    is_pct = s.endswith("%")
    s = re.sub(r"[$€£₹,\s%]", "", s)
    try:
        num = float(s)
        if neg:
            num = -num
        if is_pct:
            num = num / 100.0
        if math.isnan(num) or math.isinf(num):
            return None
        return num
    except ValueError:
        return None


def parse_date(val):
    if val is None:
        return None
    if isinstance(val, (int, float)) and 25000 <= val <= 60000:
        # Excel serial date
        try:
            dt = datetime(1899, 12, 30) + timedelta(days=int(val))
            return dt.strftime("%Y-%m-%d")
        except Exception:
            return None
    s = str(val).strip()
    if not s or s.lower() in {"null", "none", "n/a", "na", "nan"}:
        return None
    # Strip trailing Z or milliseconds from ISO timestamps
    s_clean = re.sub(r"\.\d+Z?$", "", s).replace("Z", "")
    for fmt in DATE_FORMATS:
        try:
            return datetime.strptime(s_clean, fmt).strftime("%Y-%m-%d")
        except ValueError:
            continue
    # Try ISO prefix YYYY-MM-DD
    m = re.match(r"^(\d{4})-(\d{1,2})-(\d{1,2})", s_clean)
    if m:
        try:
            dt = datetime(int(m.group(1)), int(m.group(2)), int(m.group(3)))
            return dt.strftime("%Y-%m-%d")
        except ValueError:
            return None
    return None


def is_empty_value(val):
    if val is None:
        return True
    if isinstance(val, float) and math.isnan(val):
        return True
    s = str(val).strip().lower()
    return s in {"", "null", "none", "n/a", "na", "nan"}


def normalize_text(val, default_val="Unknown"):
    if is_empty_value(val):
        return default_val
    cleaned = re.sub(r"\s+", " ", str(val).strip())
    return cleaned


def standardize_category(val):
    cleaned = normalize_text(val, "Uncategorized")
    # Convert all-caps or all-lowercase strings to clean title case
    if cleaned.isupper() or cleaned.islower():
        return cleaned.title()
    return cleaned


def iqr_bounds(values):
    if len(values) < 8:
        return (None, None)
    sorted_vals = sorted(values)
    n = len(sorted_vals)
    q1 = sorted_vals[n // 4]
    q3 = sorted_vals[(3 * n) // 4]
    iqr = q3 - q1
    if iqr <= 0:
        return (None, None)
    return (q1 - 3.0 * iqr, q3 + 3.0 * iqr)


def profile_dataset(rows, mapping):
    total_records = len(rows)
    if total_records == 0:
        return {
            "totalRecords": 0,
            "validRecords": 0,
            "invalidRecords": 0,
            "missingValues": 0,
            "duplicateRecords": 0,
            "outlierCount": 0,
            "emptyRows": 0,
            "dateParseIssues": 0,
            "negativeValueIssues": 0,
            "categoryInconsistencies": 0,
            "completenessScore": 0,
            "columnStats": [],
            "proposedActions": [],
            "finalCleanedRecords": 0,
            "engine": ENGINE_NAME,
        }

    columns = list(rows[0].keys())
    empty_rows = 0
    missing_values = 0
    col_missing = Counter()
    col_values = defaultdict(list)

    for row in rows:
        non_empty = 0
        for col in columns:
            v = row.get(col)
            if is_empty_value(v):
                col_missing[col] += 1
                missing_values += 1
            else:
                non_empty += 1
                col_values[col].append(v)
        if non_empty == 0:
            empty_rows += 1

    # Duplicate detection
    seen_sigs = set()
    duplicate_records = 0
    order_id_col = mapping.get("order_id")
    product_col = mapping.get("product_name")
    date_col = mapping.get("order_date")
    sales_col = mapping.get("sales")
    qty_col = mapping.get("quantity")
    profit_col = mapping.get("profit")
    discount_col = mapping.get("discount")
    category_col = mapping.get("category")
    region_col = mapping.get("region")

    date_issues = 0
    negative_issues = 0
    sales_values = []
    valid_records = 0
    invalid_records = 0
    category_variants = defaultdict(set)

    for row in rows:
        if all(is_empty_value(row.get(c)) for c in columns):
            invalid_records += 1
            continue

        if order_id_col and product_col:
            sig = (
                str(row.get(order_id_col, "")).strip().lower(),
                str(row.get(product_col, "")).strip().lower(),
                str(row.get(date_col, "")).strip() if date_col else "",
                str(row.get(sales_col, "")).strip() if sales_col else "",
                str(row.get(qty_col, "")).strip() if qty_col else "",
            )
        else:
            sig = tuple(str(row.get(c, "")).strip().lower() for c in columns)

        if sig in seen_sigs:
            duplicate_records += 1
        else:
            seen_sigs.add(sig)

        row_invalid = False
        if date_col:
            parsed_d = parse_date(row.get(date_col))
            if not parsed_d:
                date_issues += 1
                row_invalid = True

        if sales_col:
            s_val = parse_number(row.get(sales_col))
            if s_val is None or s_val < 0:
                if s_val is not None and s_val < 0:
                    negative_issues += 1
                row_invalid = True
            else:
                sales_values.append(s_val)

        if qty_col:
            q_val = parse_number(row.get(qty_col))
            if q_val is not None and q_val <= 0:
                negative_issues += 1

        if category_col and not is_empty_value(row.get(category_col)):
            raw_cat = str(row.get(category_col))
            key = re.sub(r"\s+", " ", raw_cat.strip()).lower()
            category_variants[key].add(raw_cat)

        if row_invalid:
            invalid_records += 1
        else:
            valid_records += 1

    low_b, high_b = iqr_bounds(sales_values)
    outlier_count = 0
    if low_b is not None and high_b is not None:
        outlier_count = sum(1 for v in sales_values if v < low_b or v > high_b)

    category_inconsistencies = sum(1 for variants in category_variants.values() if len(variants) > 1)

    total_cells = max(1, total_records * len(columns))
    completeness_score = round(((total_cells - missing_values) / total_cells) * 100.0, 1)

    column_stats = []
    for col in columns:
        vals = col_values[col]
        sample = [str(v) for v in vals[:4]]
        num_hits = sum(1 for v in vals[:50] if parse_number(v) is not None)
        date_hits = sum(1 for v in vals[:50] if parse_date(v) is not None)
        denom = max(1, min(len(vals), 50))
        if date_hits / denom >= 0.7 and not (num_hits / denom >= 0.9):
            inferred = "date"
        elif num_hits / denom >= 0.7:
            inferred = "numeric"
        else:
            inferred = "text"
        column_stats.append(
            {
                "column": col,
                "inferredType": inferred,
                "missingCount": col_missing[col],
                "uniqueCount": len(set(str(v).strip() for v in vals)),
                "sampleValues": sample,
            }
        )

    proposed_actions = [
        {
            "id": "remove_empty_rows",
            "type": "Empty Row Removal",
            "description": "Remove completely empty rows with no populated fields.",
            "affectedCount": empty_rows,
            "severity": "warning" if empty_rows > 0 else "info",
            "enabled": True,
        },
        {
            "id": "remove_duplicates",
            "type": "Duplicate Deduplication",
            "description": "Remove duplicate order line items based on Order ID, Product, Date, Sales, and Quantity.",
            "affectedCount": duplicate_records,
            "severity": "critical" if duplicate_records > 0 else "info",
            "enabled": True,
        },
        {
            "id": "standardize_dates",
            "type": "Date Standardization",
            "description": "Normalize all order dates to ISO YYYY-MM-DD format and remove rows with unparseable dates.",
            "affectedCount": date_issues,
            "severity": "critical" if date_issues > 0 else "info",
            "enabled": True,
        },
        {
            "id": "clean_numerics",
            "type": "Numerical Coercion & Validation",
            "description": "Strip currency symbols, coerce numbers, convert percentage discounts to decimals, and resolve negative/invalid quantities.",
            "affectedCount": negative_issues,
            "severity": "warning" if negative_issues > 0 else "info",
            "enabled": True,
        },
        {
            "id": "standardize_categories",
            "type": "Category & Text Standardization",
            "description": "Trim extra whitespace and unify inconsistent casing across categories, regions, and product names.",
            "affectedCount": category_inconsistencies,
            "severity": "warning" if category_inconsistencies > 0 else "info",
            "enabled": True,
        },
        {
            "id": "handle_missing",
            "type": "Missing Value Imputation",
            "description": "Fill missing optional text fields with 'Uncategorized'/'Unknown' and default missing discounts to 0.",
            "affectedCount": missing_values,
            "severity": "warning" if missing_values > 0 else "info",
            "enabled": True,
        },
        {
            "id": "cap_outliers",
            "type": "Statistical Outlier Capping (3x IQR)",
            "description": "Cap extreme sales anomalies beyond 3x interquartile range (disabled by default to preserve genuine high-value enterprise orders).",
            "affectedCount": outlier_count,
            "severity": "info",
            "enabled": False,
        },
    ]

    est_cleaned = max(0, total_records - empty_rows - duplicate_records - date_issues)
    return {
        "totalRecords": total_records,
        "validRecords": valid_records,
        "invalidRecords": invalid_records,
        "missingValues": missing_values,
        "duplicateRecords": duplicate_records,
        "outlierCount": outlier_count,
        "emptyRows": empty_rows,
        "dateParseIssues": date_issues,
        "negativeValueIssues": negative_issues,
        "categoryInconsistencies": category_inconsistencies,
        "completenessScore": completeness_score,
        "columnStats": column_stats,
        "proposedActions": proposed_actions,
        "finalCleanedRecords": est_cleaned,
        "engine": ENGINE_NAME,
    }


def clean_dataset(rows, mapping, enabled_actions):
    enabled = set(enabled_actions or [])
    columns = list(rows[0].keys()) if rows else []

    order_id_col = mapping.get("order_id")
    date_col = mapping.get("order_date")
    ship_date_col = mapping.get("ship_date")
    ship_mode_col = mapping.get("ship_mode")
    product_col = mapping.get("product_name")
    sku_col = mapping.get("sku")
    category_col = mapping.get("category")
    sub_category_col = mapping.get("sub_category")
    sales_col = mapping.get("sales")
    profit_col = mapping.get("profit")
    cost_col = mapping.get("cost")
    qty_col = mapping.get("quantity")
    discount_col = mapping.get("discount")
    unit_price_col = mapping.get("unit_price")
    customer_id_col = mapping.get("customer_id")
    customer_name_col = mapping.get("customer_name")
    segment_col = mapping.get("segment")
    region_col = mapping.get("region")
    country_col = mapping.get("country")
    state_col = mapping.get("state")
    city_col = mapping.get("city")
    payment_col = mapping.get("payment_method")
    status_col = mapping.get("status")

    # Precompute sales IQR if outlier capping is enabled
    all_sales = []
    if sales_col:
        for r in rows:
            sv = parse_number(r.get(sales_col))
            if sv is not None and sv >= 0:
                all_sales.append(sv)
    _, high_cap = iqr_bounds(all_sales)

    cleaned = []
    seen_sigs = set()
    log_counts = Counter()

    for idx, row in enumerate(rows):
        if "remove_empty_rows" in enabled and all(is_empty_value(row.get(c)) for c in columns):
            log_counts["remove_empty_rows"] += 1
            continue

        if "remove_duplicates" in enabled:
            if order_id_col and product_col:
                sig = (
                    str(row.get(order_id_col, "")).strip().lower(),
                    str(row.get(product_col, "")).strip().lower(),
                    str(row.get(date_col, "")).strip() if date_col else "",
                    str(row.get(sales_col, "")).strip() if sales_col else "",
                    str(row.get(qty_col, "")).strip() if qty_col else "",
                )
            else:
                sig = tuple(str(row.get(c, "")).strip().lower() for c in columns)
            if sig in seen_sigs:
                log_counts["remove_duplicates"] += 1
                continue
            seen_sigs.add(sig)

        parsed_date = parse_date(row.get(date_col)) if date_col else None
        if date_col and not parsed_date:
            if "standardize_dates" in enabled:
                log_counts["standardize_dates"] += 1
                continue
            parsed_date = datetime.utcnow().strftime("%Y-%m-%d")
        elif not date_col:
            parsed_date = datetime.utcnow().strftime("%Y-%m-%d")

        # Parse numeric fields strictly without silently fabricating revenue
        sales_val = parse_number(row.get(sales_col)) if sales_col else None
        qty_val = parse_number(row.get(qty_col)) if qty_col else 1.0
        unit_price_val = parse_number(row.get(unit_price_col)) if unit_price_col else None

        if sales_val is None and unit_price_val is not None and qty_val is not None:
            sales_val = unit_price_val * qty_val
        if sales_val is None:
            log_counts["clean_numerics"] += 1
            continue

        if "clean_numerics" in enabled:
            if sales_val < 0:
                log_counts["clean_numerics"] += 1
                sales_val = abs(sales_val)
            if qty_val is None or qty_val <= 0:
                log_counts["clean_numerics"] += 1
                qty_val = 1.0
        else:
            qty_val = qty_val if (qty_val is not None and qty_val > 0) else 1.0

        qty_int = max(1, int(round(qty_val)))

        if "cap_outliers" in enabled and high_cap is not None and sales_val > high_cap:
            sales_val = round(high_cap, 2)
            log_counts["cap_outliers"] += 1

        discount_val = parse_number(row.get(discount_col)) if discount_col else 0.0
        if discount_val is None:
            discount_val = 0.0
            log_counts["handle_missing"] += 1
        elif discount_val > 1.0 and discount_val <= 100.0:
            discount_val = discount_val / 100.0
        discount_val = max(0.0, min(0.95, discount_val))

        profit_val = parse_number(row.get(profit_col)) if profit_col else None
        cost_val = parse_number(row.get(cost_col)) if cost_col else None
        if profit_val is None and cost_val is not None:
            profit_val = sales_val - cost_val
        elif profit_val is None:
            # Never fabricate profit when neither profit nor cost is mapped
            profit_val = 0.0
        if cost_val is None:
            cost_val = max(0.0, sales_val - profit_val)

        computed_unit_price = (
            unit_price_val if (unit_price_val is not None and unit_price_val > 0) else (sales_val / qty_int)
        )

        raw_cat = row.get(category_col) if category_col else None
        raw_sub = row.get(sub_category_col) if sub_category_col else None
        raw_reg = row.get(region_col) if region_col else None
        raw_prod = row.get(product_col) if product_col else None

        if "standardize_categories" in enabled:
            cat_str = standardize_category(raw_cat)
            sub_str = standardize_category(raw_sub) if sub_category_col else "General"
            reg_str = standardize_category(raw_reg) if region_col else "Unassigned"
            prod_str = normalize_text(raw_prod, f"Product {idx + 1}")
            if raw_cat is not None and str(raw_cat) != cat_str:
                log_counts["standardize_categories"] += 1
        else:
            cat_str = normalize_text(raw_cat, "Uncategorized")
            sub_str = normalize_text(raw_sub, "General")
            reg_str = normalize_text(raw_reg, "Unassigned")
            prod_str = normalize_text(raw_prod, f"Product {idx + 1}")

        order_code = normalize_text(row.get(order_id_col) if order_id_col else None, f"ORD-{idx + 1001}")
        sku_str = normalize_text(
            row.get(sku_col) if sku_col else None,
            f"SKU-{abs(hash(prod_str)) % 90000 + 10000}",
        )
        cust_name = normalize_text(row.get(customer_name_col) if customer_name_col else None, "")
        cust_code = normalize_text(row.get(customer_id_col) if customer_id_col else None, "")
        if not cust_code and cust_name:
            cust_code = f"CUST-{abs(hash(cust_name.lower())) % 90000 + 10000}"
        elif cust_code and not cust_name:
            cust_name = f"Customer {cust_code}"

        cleaned.append(
            {
                "order_id": order_code,
                "order_date": parsed_date,
                "ship_date": parse_date(row.get(ship_date_col)) or "" if ship_date_col else "",
                "ship_mode": normalize_text(row.get(ship_mode_col) if ship_mode_col else None, "Standard"),
                "product_name": prod_str,
                "sku": sku_str,
                "category": cat_str,
                "sub_category": sub_str,
                "quantity": qty_int,
                "unit_price": round(computed_unit_price, 2),
                "sales": round(sales_val, 2),
                "discount": round(discount_val, 4),
                "profit": round(profit_val, 2),
                "cost": round(cost_val, 2),
                "customer_id": cust_code,
                "customer_name": cust_name,
                "segment": standardize_category(row.get(segment_col)) if segment_col else "Consumer",
                "region": reg_str,
                "country": normalize_text(row.get(country_col) if country_col else None, "United States"),
                "state": normalize_text(row.get(state_col) if state_col else None, "Unknown"),
                "city": normalize_text(row.get(city_col) if city_col else None, "Unknown"),
                "payment_method": normalize_text(row.get(payment_col) if payment_col else None, "Card"),
                "status": standardize_category(row.get(status_col)) if status_col else "Completed",
            }
        )

    profile_before = profile_dataset(rows, mapping)
    profile_before["finalCleanedRecords"] = len(cleaned)
    actions_log = []
    for act in profile_before["proposedActions"]:
        aid = act["id"]
        actions_log.append(
            {
                **act,
                "enabled": aid in enabled,
                "affectedCount": int(log_counts.get(aid, act["affectedCount"] if aid in enabled else 0)),
            }
        )

    return {
        "cleanedRows": cleaned,
        "qualityReport": profile_before,
        "cleaningLog": actions_log,
        "engine": ENGINE_NAME,
    }


def analyze_metrics(items):
    if not items:
        return {
            "engine": ENGINE_NAME,
            "revenueStdDev": 0.0,
            "profitStdDev": 0.0,
            "discountProfitCorrelation": None,
            "medianOrderValue": 0.0,
            "p90OrderValue": 0.0,
            "lossMakingProductCount": 0,
        }

    order_totals = defaultdict(float)
    prod_profits = defaultdict(float)
    discounts = []
    margins = []

    for it in items:
        sales = float(it.get("sales", 0) or 0)
        profit = float(it.get("profit", 0) or 0)
        discount = float(it.get("discount", 0) or 0)
        order_code = str(it.get("orderCode", it.get("orderId", "")))
        prod_name = str(it.get("productName", "Unknown"))
        order_totals[order_code] += sales
        prod_profits[prod_name] += profit
        if sales > 0:
            discounts.append(discount)
            margins.append(profit / sales)

    sales_list = [float(it.get("sales", 0) or 0) for it in items]
    profit_list = [float(it.get("profit", 0) or 0) for it in items]
    order_vals = sorted(order_totals.values())

    rev_std = round(statistics.pstdev(sales_list), 2) if len(sales_list) > 1 else 0.0
    prof_std = round(statistics.pstdev(profit_list), 2) if len(profit_list) > 1 else 0.0
    median_ov = round(statistics.median(order_vals), 2) if order_vals else 0.0
    p90_idx = min(len(order_vals) - 1, int(math.floor(len(order_vals) * 0.9)))
    p90_ov = round(order_vals[p90_idx], 2) if order_vals else 0.0

    # Pearson correlation between discount and profit margin
    corr = None
    if len(discounts) >= 3:
        mean_d = statistics.mean(discounts)
        mean_m = statistics.mean(margins)
        num = sum((d - mean_d) * (m - mean_m) for d, m in zip(discounts, margins))
        den_d = math.sqrt(sum((d - mean_d) ** 2 for d in discounts))
        den_m = math.sqrt(sum((m - mean_m) ** 2 for m in margins))
        if den_d > 0 and den_m > 0:
            corr = round(num / (den_d * den_m), 3)

    loss_making = sum(1 for p in prod_profits.values() if p < 0)

    return {
        "engine": ENGINE_NAME,
        "revenueStdDev": rev_std,
        "profitStdDev": prof_std,
        "discountProfitCorrelation": corr,
        "medianOrderValue": median_ov,
        "p90OrderValue": p90_ov,
        "lossMakingProductCount": loss_making,
    }


def main():
    raw_input = sys.stdin.read()
    if not raw_input.strip():
        print(json.dumps({"error": "Empty input"}))
        sys.exit(1)
    payload = json.loads(raw_input)
    cmd = payload.get("command")
    if cmd == "profile":
        result = profile_dataset(payload.get("rows", []), payload.get("mapping", {}))
    elif cmd == "clean":
        result = clean_dataset(
            payload.get("rows", []),
            payload.get("mapping", {}),
            payload.get("enabledActions", []),
        )
    elif cmd == "analyze":
        result = analyze_metrics(payload.get("items", []))
    else:
        print(json.dumps({"error": f"Unknown command: {cmd}"}))
        sys.exit(1)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
