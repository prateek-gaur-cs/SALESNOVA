# SALESNOVA — Smart E-Commerce Analytics Platform

**Tagline:** *Turn Your Sales Data Into Smarter Business Decisions.*

SALESNOVA is a full-stack E-Commerce Business Intelligence SaaS platform allowing retail stores and online sellers to register isolated business accounts, upload CSV/Excel sales datasets, validate and clean data via Python, explore interactive sales/profitability/product/customer/regional dashboards, run read-only SQL analytics, ask grounded Gemini AI business questions, and export CSV/XLSX/PDF reports.

---

## Architecture Overview

| Layer | Live AI Studio Stack | Standalone / External Reference Included |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS 4, Lucide React, Recharts, jsPDF, PapaParse | Same |
| **Backend Server** | Express (`server.ts`) + TypeScript (`tsx`), Multer upload validation, ExcelJS (`.xlsx`), server-side Gemini SDK | Optional standalone FastAPI + Pandas/Seaborn worker (`python/fastapi_service.py`) |
| **Python Analytics** | `python/analytics_engine.py` executed server-side via safe `spawn('python3', ...)` stdin/stdout JSON bridge (auto-uses Pandas/NumPy when installed, falls back cleanly to Python 3.11 stdlib) | `python/requirements.txt` for Pandas, NumPy, Matplotlib, Seaborn, FastAPI |
| **Relational Database** | Google Cloud SQL (PostgreSQL) via Drizzle ORM (`src/db/schema.ts`, 9 normalized tables with FKs & indexes) | Complete MySQL 8.0+ schema & SQL script library (`sql/mysql_schema.sql`, `sql/analytics_queries.sql`) |
| **Authentication** | Firebase Google Sign-In (`firebase-admin` token verification) + Email/Password (`scrypt` salted hashes + HMAC-SHA256 in-memory bearer tokens) | Same |
| **AI Assistant** | Google Gemini API (`@google/genai`, model `gemini-4-hydrogen`) strictly server-side grounded in calculated metrics | Requires `GEMINI_API_KEY` |

---

## Relational Database Schema (9 Tables)

Defined in `src/db/schema.ts` (PostgreSQL / Drizzle ORM) and mirrored in `sql/mysql_schema.sql` (MySQL 8.0+):
1. `users` — User accounts, provider, profile fields, and `scrypt` password hashes.
2. `businesses` — Multi-tenant business workspaces (currency, country, target margin, preferences, `active_dataset_id`).
3. `datasets` — Raw upload preservation (`raw_rows_json`), cleaned outputs, column mappings, quality metrics, and `is_demo` separation.
4. `categories` — Product categories & sub-categories.
5. `regions` — Territory, country, state, and city hierarchy.
6. `customers` — Real customer records (never fabricated when unmapped).
7. `products` — Product SKU catalog with unit price & unit cost.
8. `orders` — Order-level headers and totals.
9. `order_items` — Line-item fact table indexed by `(business_id, dataset_id, order_date)`.

---

## Included 15 Functional Pages

1. **Dashboard** — 8 KPI cards + 8 interactive charts responding live to date/category/region/product filters.
2. **Sales Analytics** — Daily/Monthly/Yearly views + Python order distribution stats (median, P90, std dev).
3. **Revenue Analysis** — Profit margin trends, discount band erosion chart, Pearson correlation, and loss-making SKUs.
4. **Product Performance** — Searchable/sortable SKU rankings, health classification, and underperforming alerts.
5. **Category Analysis** — Category & sub-category revenue, profit, margin vs. discount comparison.
6. **Customer Analytics** — Unique, new vs. repeat customers, lifetime spend, purchase frequency, and RFM segments.
7. **Regional Analytics** — Regional revenue share, state ranking chart, and top cities performance table.
8. **Orders & Transactions** — Searchable, filterable, sortable, paginated ledger with order detail modal.
9. **Data Management** — Drag-and-drop CSV/XLSX Upload Center with column detection, explicit field mapping confirmation, Demo Mode loader, and dataset registry.
10. **Data Cleaning** — Python data quality dashboard, toggleable cleaning pipeline, raw vs. cleaned preview, and cleaned CSV/XLSX downloads.
11. **AI Business Insights** — Server-side Gemini AI executive briefing + interactive conversational Q&A with verified numerical evidence.
12. **SQL Analytics** — 8 curated business SQL presets (CTEs, Window functions, JOINs, CASE WHEN, HAVING, Subqueries) + live read-only isolated SQL editor.
13. **Reports & Exports** — 8 business report templates exporting real calculated data to **PDF**, **Excel (.xlsx)**, and **CSV**.
14. **Business Settings** — Update business profile, currency, margin thresholds, and create/switch isolated business workspaces.
15. **User Profile** — Update personal profile details and securely manage account password.

---

## Local Installation & Running

### 1. Environment Variables
Copy `.env.example` to `.env` and configure your credentials:
- `GEMINI_API_KEY`: Required for **AI Business Insights** (configured via **Settings > Secrets** in AI Studio).
- `SQL_HOST`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD`, `SQL_ADMIN_USER`, `SQL_ADMIN_PASSWORD`: Provisioned automatically by Cloud SQL in AI Studio.

### 2. Install & Run
```bash
npm install
npm run dev
```
The full-stack Express + Vite application starts on `http://localhost:3000`.

### 3. Production Build
```bash
npm run build
NODE_ENV=production npm start
```

### 4. Optional Standalone FastAPI + Pandas/Seaborn Worker
```bash
pip install -r python/requirements.txt
uvicorn python.fastapi_service:app --host 0.0.0.0 --port 8000
```

### 5. Verification & Testing Checklist
- Run `npm run lint` (`tsc --noEmit`) to verify TypeScript types across client and server.
- Run `npm run build` to verify the production Vite bundle.
- Test registration/login, workspace setup, sample dataset loading, custom CSV/XLSX upload with column mapping, Python cleaning rules, live SQL queries, Gemini AI briefing, and CSV/XLSX/PDF report exports.
