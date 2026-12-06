import 'dotenv/config';
import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import Papa from 'papaparse';
import ExcelJS from 'exceljs';
import { and, desc, eq } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import { businesses, datasets, users } from './src/db/schema.ts';
import { hashPassword, signSessionToken, verifyPassword } from './src/lib/auth-crypto.ts';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import {
  computeBusinessAnalytics,
  getActiveDatasetForBusiness,
  getOrdersTransactions,
  mapDatasetSummary,
} from './src/server/analytics-service.ts';
import {
  detectColumnMetadataAndMappings,
  ingestCleanedRowsToSql,
  parseUploadedFile,
  processAndActivateDataset,
  STANDARD_FIELD_DEFS,
} from './src/server/dataset-ingestion.ts';
import { askBusinessAssistant, generateExecutiveInsights } from './src/server/gemini-service.ts';
import { cleanDatasetPython, profileDatasetPython } from './src/server/python-bridge.ts';
import { generateSampleEcommerceDataset } from './src/server/sample-dataset.ts';
import { executeScopedAnalyticsSql, SQL_PRESETS } from './src/server/sql-service.ts';
import type { AnalyticsFilters, BusinessProfile } from './src/types/salesnova.ts';

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));

// File upload handler (memory storage, 15MB limit, strict file extension allowlist)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.csv' || ext === '.xlsx') {
      cb(null, true);
    } else {
      cb(new Error('Only CSV (.csv) and Excel (.xlsx) files are supported.'));
    }
  },
});

function formatBusiness(b: typeof businesses.$inferSelect): BusinessProfile {
  let preferences: BusinessProfile['preferences'] = {};
  try {
    preferences = JSON.parse(b.preferencesJson || '{}');
  } catch {
    preferences = {};
  }
  return {
    id: b.id,
    ownerUserId: b.ownerUserId,
    name: b.name,
    businessType: b.businessType,
    country: b.country,
    currency: b.currency,
    timezone: b.timezone,
    fiscalYearStart: b.fiscalYearStart,
    targetMarginPct: b.targetMarginPct,
    activeDatasetId: b.activeDatasetId,
    preferences,
    createdAt: b.createdAt.toISOString(),
  };
}

async function verifyBusinessOwnership(userId: number, businessIdRaw: string) {
  const businessId = Number(businessIdRaw);
  if (!Number.isInteger(businessId) || businessId <= 0) {
    return null;
  }
  const rows = await db
    .select()
    .from(businesses)
    .where(and(eq(businesses.id, businessId), eq(businesses.ownerUserId, userId)))
    .limit(1);
  return rows[0] ?? null;
}

function sanitizeCsvCell(val: unknown): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(s)) {
    return `'${s}`;
  }
  return s;
}

function parseFilters(query: express.Request['query']): AnalyticsFilters {
  const allowedPresets = new Set([
    'all',
    'today',
    '7d',
    '30d',
    '90d',
    'this_month',
    'this_year',
    'custom',
  ]);
  const rawPreset = String(query.datePreset || 'all');
  return {
    datePreset: (allowedPresets.has(rawPreset) ? rawPreset : 'all') as AnalyticsFilters['datePreset'],
    startDate: typeof query.startDate === 'string' ? query.startDate.slice(0, 10) : '',
    endDate: typeof query.endDate === 'string' ? query.endDate.slice(0, 10) : '',
    category: typeof query.category === 'string' ? query.category : 'all',
    region: typeof query.region === 'string' ? query.region : 'all',
    product: typeof query.product === 'string' ? query.product : 'all',
  };
}

// ============================================================================
// Health & Public Template Download
// ============================================================================
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'SALESNOVA API' });
});

app.get('/api/sample-dataset/download', (_req, res) => {
  const { rows } = generateSampleEcommerceDataset();
  const safeRows = rows.map((r) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) {
      out[k] = sanitizeCsvCell(v);
    }
    return out;
  });
  const csv = Papa.unparse(safeRows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="salesnova_sample_ecommerce.csv"');
  res.send(csv);
});

// ============================================================================
// Authentication & User Profile Routes
// ============================================================================
app.post('/api/auth/register', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const fullName = String(req.body?.fullName || '').trim();
    const jobTitle = String(req.body?.jobTitle || 'Business Owner').trim();

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long.' });
    }
    if (!fullName) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }

    const existing = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    }

    const uid = `local_${crypto.randomUUID()}`;
    const passwordHash = hashPassword(password);

    const [created] = await db
      .insert(users)
      .values({
        uid,
        email,
        fullName,
        passwordHash,
        authProvider: 'email',
        role: 'owner',
        jobTitle,
      })
      .returning();

    const token = signSessionToken({ uid: created.uid, userId: created.id, email: created.email });
    return res.status(201).json({
      token,
      user: {
        id: created.id,
        uid: created.uid,
        email: created.email,
        fullName: created.fullName,
        authProvider: created.authProvider,
        role: created.role,
        jobTitle: created.jobTitle,
        phone: created.phone,
        createdAt: created.createdAt.toISOString(),
      },
      businesses: [],
    });
  } catch (err) {
    console.error('Register error:', err);
    return res.status(500).json({ error: 'Unable to complete registration right now.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }

    const rows = await db.select().from(users).where(eq(users.email, email)).limit(1);
    const user = rows[0];
    if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const userBusinesses = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerUserId, user.id))
      .orderBy(desc(businesses.createdAt));

    const token = signSessionToken({ uid: user.uid, userId: user.id, email: user.email });
    return res.json({
      token,
      user: {
        id: user.id,
        uid: user.uid,
        email: user.email,
        fullName: user.fullName,
        authProvider: user.authProvider,
        role: user.role,
        jobTitle: user.jobTitle,
        phone: user.phone,
        createdAt: user.createdAt.toISOString(),
      },
      businesses: userBusinesses.map(formatBusiness),
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ error: 'Unable to sign in right now.' });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const u = req.user!;
    const userBusinesses = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerUserId, u.id))
      .orderBy(desc(businesses.createdAt));

    const [fullUser] = await db.select().from(users).where(eq(users.id, u.id)).limit(1);

    return res.json({
      user: {
        id: u.id,
        uid: u.uid,
        email: u.email,
        fullName: fullUser?.fullName || u.fullName,
        authProvider: u.authProvider,
        role: u.role,
        jobTitle: fullUser?.jobTitle || u.jobTitle,
        phone: fullUser?.phone || u.phone,
        createdAt: fullUser?.createdAt.toISOString(),
      },
      businesses: userBusinesses.map(formatBusiness),
    });
  } catch (err) {
    console.error('Fetch me error:', err);
    return res.status(500).json({ error: 'Failed to load account details.' });
  }
});

app.put('/api/auth/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const fullName = String(req.body?.fullName || '').trim();
    const jobTitle = String(req.body?.jobTitle || '').trim();
    const phone = String(req.body?.phone || '').trim();

    if (!fullName) {
      return res.status(400).json({ error: 'Full name cannot be empty.' });
    }

    const [updated] = await db
      .update(users)
      .set({
        fullName: fullName.slice(0, 120),
        jobTitle: jobTitle.slice(0, 100),
        phone: phone.slice(0, 40),
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.user!.id))
      .returning();

    return res.json({
      user: {
        id: updated.id,
        uid: updated.uid,
        email: updated.email,
        fullName: updated.fullName,
        authProvider: updated.authProvider,
        role: updated.role,
        jobTitle: updated.jobTitle,
        phone: updated.phone,
        createdAt: updated.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ error: 'Failed to update profile.' });
  }
});

app.put('/api/auth/password', requireAuth, async (req: AuthRequest, res) => {
  try {
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');

    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'New password must be at least 8 characters long.' });
    }

    const [userRow] = await db.select().from(users).where(eq(users.id, req.user!.id)).limit(1);
    if (!userRow) {
      return res.status(404).json({ error: 'Account not found.' });
    }

    if (userRow.passwordHash) {
      if (!currentPassword || !verifyPassword(currentPassword, userRow.passwordHash)) {
        return res.status(400).json({ error: 'Current password is incorrect.' });
      }
    }

    const nextHash = hashPassword(newPassword);
    await db
      .update(users)
      .set({ passwordHash: nextHash, updatedAt: new Date() })
      .where(eq(users.id, userRow.id));

    return res.json({ message: 'Password updated successfully.' });
  } catch (err) {
    console.error('Password update error:', err);
    return res.status(500).json({ error: 'Failed to update password.' });
  }
});

// ============================================================================
// Business Account Routes (Strict User Isolation)
// ============================================================================
app.get('/api/businesses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(businesses)
      .where(eq(businesses.ownerUserId, req.user!.id))
      .orderBy(desc(businesses.createdAt));
    return res.json({ businesses: rows.map(formatBusiness) });
  } catch (err) {
    console.error('List businesses error:', err);
    return res.status(500).json({ error: 'Failed to fetch businesses.' });
  }
});

app.post('/api/businesses', requireAuth, async (req: AuthRequest, res) => {
  try {
    const name = String(req.body?.name || '').trim();
    const businessType = String(req.body?.businessType || 'E-Commerce Store').trim();
    const country = String(req.body?.country || 'United States').trim();
    const currency = String(req.body?.currency || 'USD').trim().toUpperCase().slice(0, 6);
    const timezone = String(req.body?.timezone || 'UTC').trim();
    const fiscalYearStart = String(req.body?.fiscalYearStart || 'January').trim();
    const targetMarginPct = Number(req.body?.targetMarginPct ?? 20);
    const loadDemo = Boolean(req.body?.loadDemo);

    if (!name) {
      return res.status(400).json({ error: 'Business name is required.' });
    }

    const [created] = await db
      .insert(businesses)
      .values({
        ownerUserId: req.user!.id,
        name: name.slice(0, 150),
        businessType: businessType.slice(0, 100),
        country: country.slice(0, 100),
        currency: currency || 'USD',
        timezone: timezone.slice(0, 64),
        fiscalYearStart: fiscalYearStart.slice(0, 32),
        targetMarginPct: Number.isFinite(targetMarginPct) ? targetMarginPct : 20,
        preferencesJson: JSON.stringify({
          defaultDateRange: 'all',
          lowMarginThreshold: 12,
          highDiscountThreshold: 20,
          emailDigest: true,
        }),
      })
      .returning();

    let updatedBiz = created;
    if (loadDemo) {
      const { rows, defaultMapping } = generateSampleEcommerceDataset();
      const processed = await processAndActivateDataset({
        businessId: created.id,
        name: 'Demo Retail E-Commerce Dataset',
        originalFilename: 'salesnova_demo_retail_2026.csv',
        fileType: 'csv',
        isDemo: true,
        rawRows: rows,
        mapping: defaultMapping,
      });
      updatedBiz = { ...created, activeDatasetId: processed.dataset.id };
    }

    return res.status(201).json({ business: formatBusiness(updatedBiz) });
  } catch (err) {
    console.error('Create business error:', err);
    return res.status(500).json({ error: 'Failed to create business workspace.' });
  }
});

app.put('/api/businesses/:businessId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
    if (!biz) {
      return res.status(404).json({ error: 'Business workspace not found.' });
    }

    const name = String(req.body?.name ?? biz.name).trim();
    const businessType = String(req.body?.businessType ?? biz.businessType).trim();
    const country = String(req.body?.country ?? biz.country).trim();
    const currency = String(req.body?.currency ?? biz.currency).trim().toUpperCase().slice(0, 6);
    const timezone = String(req.body?.timezone ?? biz.timezone).trim();
    const fiscalYearStart = String(req.body?.fiscalYearStart ?? biz.fiscalYearStart).trim();
    const targetMarginPct = Number(req.body?.targetMarginPct ?? biz.targetMarginPct);
    const preferences = req.body?.preferences ?? JSON.parse(biz.preferencesJson || '{}');

    if (!name) {
      return res.status(400).json({ error: 'Business name cannot be empty.' });
    }

    const [updated] = await db
      .update(businesses)
      .set({
        name: name.slice(0, 150),
        businessType: businessType.slice(0, 100),
        country: country.slice(0, 100),
        currency: currency || 'USD',
        timezone: timezone.slice(0, 64),
        fiscalYearStart: fiscalYearStart.slice(0, 32),
        targetMarginPct: Number.isFinite(targetMarginPct) ? targetMarginPct : biz.targetMarginPct,
        preferencesJson: JSON.stringify(preferences),
        updatedAt: new Date(),
      })
      .where(eq(businesses.id, biz.id))
      .returning();

    return res.json({ business: formatBusiness(updated) });
  } catch (err) {
    console.error('Update business error:', err);
    return res.status(500).json({ error: 'Failed to update business settings.' });
  }
});

// ============================================================================
// Data Upload Center, Dataset Management & Python Data Cleaning Routes
// ============================================================================
app.get('/api/businesses/:businessId/datasets', requireAuth, async (req: AuthRequest, res) => {
  try {
    const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
    if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

    const rows = await db
      .select()
      .from(datasets)
      .where(eq(datasets.businessId, biz.id))
      .orderBy(desc(datasets.createdAt));

    return res.json({
      activeDatasetId: biz.activeDatasetId,
      datasets: rows.map(mapDatasetSummary),
      standardFields: STANDARD_FIELD_DEFS.map(({ key, label, required }) => ({ key, label, required })),
    });
  } catch (err) {
    console.error('List datasets error:', err);
    return res.status(500).json({ error: 'Failed to load datasets.' });
  }
});

app.post(
  '/api/businesses/:businessId/datasets/inspect',
  requireAuth,
  upload.single('file'),
  async (req: AuthRequest, res) => {
    try {
      const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
      if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });
      if (!req.file) {
        return res.status(400).json({ error: 'Please select a CSV or Excel XLSX file to upload.' });
      }

      const { rows, columns, fileType } = await parseUploadedFile(req.file.buffer, req.file.originalname);
      if (rows.length === 0 || columns.length === 0) {
        return res.status(400).json({ error: 'The uploaded file appears to be empty or has no header row.' });
      }

      const detection = detectColumnMetadataAndMappings(columns, rows);
      const qualityPreview = await profileDatasetPython(rows, detection.suggestedMapping);

      return res.json({
        filename: req.file.originalname,
        fileType,
        rowCount: rows.length,
        columnCount: columns.length,
        columns,
        previewRows: rows.slice(0, 12),
        possibleDateColumns: detection.possibleDateColumns,
        numericalColumns: detection.numericalColumns,
        suggestedMapping: detection.suggestedMapping,
        standardFields: STANDARD_FIELD_DEFS.map(({ key, label, required }) => ({ key, label, required })),
        qualityPreview,
        rawRows: rows,
      });
    } catch (err) {
      console.error('Inspect upload error:', err);
      return res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to parse uploaded file.',
      });
    }
  }
);

app.post('/api/businesses/:businessId/datasets/commit', requireAuth, async (req: AuthRequest, res) => {
  try {
    const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
    if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

    const name = String(req.body?.name || '').trim() || 'Uploaded Sales Dataset';
    const originalFilename = String(req.body?.originalFilename || 'upload.csv').trim();
    const fileType = req.body?.fileType === 'xlsx' ? 'xlsx' : 'csv';
    const rawRows = Array.isArray(req.body?.rawRows) ? req.body.rawRows : [];
    const mapping = (req.body?.mapping && typeof req.body.mapping === 'object' ? req.body.mapping : {}) as Record<
      string,
      string
    >;
    const enabledActions = Array.isArray(req.body?.enabledActions)
      ? (req.body.enabledActions as string[])
      : undefined;

    if (rawRows.length === 0) {
      return res.status(400).json({ error: 'No records provided for ingestion.' });
    }
    if (!mapping.order_date || !mapping.product_name || (!mapping.sales && !mapping.unit_price)) {
      return res.status(400).json({
        error:
          'Please explicitly confirm mappings for Order Date, Product Name, and Sales Amount (or Unit Price) before processing.',
      });
    }

    const result = await processAndActivateDataset({
      businessId: biz.id,
      name: name.slice(0, 140),
      originalFilename: originalFilename.slice(0, 180),
      fileType,
      isDemo: false,
      rawRows,
      mapping,
      enabledActions,
    });

    return res.status(201).json({
      dataset: mapDatasetSummary(result.dataset),
      qualityReport: result.qualityReport,
      cleanedCount: result.cleanedCount,
    });
  } catch (err) {
    console.error('Commit dataset error:', err);
    return res.status(500).json({
      error: err instanceof Error ? err.message : 'Failed to process and ingest dataset.',
    });
  }
});

app.post('/api/businesses/:businessId/datasets/load-demo', requireAuth, async (req: AuthRequest, res) => {
  try {
    const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
    if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

    // Reuse existing demo dataset if already loaded for this business, else generate fresh
    const existingDemo = await db
      .select()
      .from(datasets)
      .where(and(eq(datasets.businessId, biz.id), eq(datasets.isDemo, true)))
      .limit(1);

    if (existingDemo.length > 0) {
      await db
        .update(businesses)
        .set({ activeDatasetId: existingDemo[0].id, updatedAt: new Date() })
        .where(eq(businesses.id, biz.id));
      return res.json({ dataset: mapDatasetSummary(existingDemo[0]), reused: true });
    }

    const { rows, defaultMapping } = generateSampleEcommerceDataset();
    const result = await processAndActivateDataset({
      businessId: biz.id,
      name: 'Demo Retail E-Commerce Dataset',
      originalFilename: 'salesnova_demo_retail_2026.csv',
      fileType: 'csv',
      isDemo: true,
      rawRows: rows,
      mapping: defaultMapping,
    });

    return res.status(201).json({ dataset: mapDatasetSummary(result.dataset), reused: false });
  } catch (err) {
    console.error('Load demo dataset error:', err);
    return res.status(500).json({ error: 'Failed to load sample dataset.' });
  }
});

app.post(
  '/api/businesses/:businessId/datasets/:datasetId/activate',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
      if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

      const datasetId = Number(req.params.datasetId);
      const [ds] = await db
        .select()
        .from(datasets)
        .where(and(eq(datasets.id, datasetId), eq(datasets.businessId, biz.id)))
        .limit(1);
      if (!ds) return res.status(404).json({ error: 'Dataset not found.' });

      await db
        .update(businesses)
        .set({ activeDatasetId: ds.id, updatedAt: new Date() })
        .where(eq(businesses.id, biz.id));

      return res.json({ activeDatasetId: ds.id, dataset: mapDatasetSummary(ds) });
    } catch (err) {
      console.error('Activate dataset error:', err);
      return res.status(500).json({ error: 'Failed to activate dataset.' });
    }
  }
);

app.delete(
  '/api/businesses/:businessId/datasets/:datasetId',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
      if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

      const datasetId = Number(req.params.datasetId);
      const [ds] = await db
        .select()
        .from(datasets)
        .where(and(eq(datasets.id, datasetId), eq(datasets.businessId, biz.id)))
        .limit(1);
      if (!ds) return res.status(404).json({ error: 'Dataset not found.' });

      await db.delete(datasets).where(eq(datasets.id, ds.id));

      if (biz.activeDatasetId === ds.id) {
        const remaining = await db
          .select()
          .from(datasets)
          .where(eq(datasets.businessId, biz.id))
          .orderBy(desc(datasets.createdAt))
          .limit(1);
        await db
          .update(businesses)
          .set({ activeDatasetId: remaining[0]?.id ?? null, updatedAt: new Date() })
          .where(eq(businesses.id, biz.id));
      }

      return res.json({ deletedId: ds.id });
    } catch (err) {
      console.error('Delete dataset error:', err);
      return res.status(500).json({ error: 'Failed to delete dataset.' });
    }
  }
);

app.get(
  '/api/businesses/:businessId/datasets/:datasetId/quality',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
      if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

      const datasetId = Number(req.params.datasetId);
      const [ds] = await db
        .select()
        .from(datasets)
        .where(and(eq(datasets.id, datasetId), eq(datasets.businessId, biz.id)))
        .limit(1);
      if (!ds) return res.status(404).json({ error: 'Dataset not found.' });

      const rawRows = JSON.parse(ds.rawRowsJson || '[]') as Record<string, unknown>[];
      const cleanedRows = JSON.parse(ds.cleanedRowsJson || '[]') as Record<string, unknown>[];
      const mapping = JSON.parse(ds.columnMappingJson || '{}') as Record<string, string>;

      const freshProfile = await profileDatasetPython(rawRows, mapping);

      return res.json({
        dataset: mapDatasetSummary(ds),
        qualityReport: freshProfile,
        rawPreview: rawRows.slice(0, 15),
        cleanedPreview: cleanedRows.slice(0, 15),
      });
    } catch (err) {
      console.error('Quality report error:', err);
      return res.status(500).json({ error: 'Failed to load data quality diagnostics.' });
    }
  }
);

app.post(
  '/api/businesses/:businessId/datasets/:datasetId/clean',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
      if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

      const datasetId = Number(req.params.datasetId);
      const [ds] = await db
        .select()
        .from(datasets)
        .where(and(eq(datasets.id, datasetId), eq(datasets.businessId, biz.id)))
        .limit(1);
      if (!ds) return res.status(404).json({ error: 'Dataset not found.' });

      // Always clean from preserved original rawRowsJson (never mutates original data!)
      const rawRows = JSON.parse(ds.rawRowsJson || '[]') as Record<string, unknown>[];
      const mapping = JSON.parse(ds.columnMappingJson || '{}') as Record<string, string>;
      const enabledActions = Array.isArray(req.body?.enabledActions)
        ? (req.body.enabledActions as string[])
        : [
            'remove_empty_rows',
            'remove_duplicates',
            'standardize_dates',
            'clean_numerics',
            'standardize_categories',
            'handle_missing',
          ];

      const cleanedResult = await cleanDatasetPython(rawRows, mapping, enabledActions);

      const [updated] = await db
        .update(datasets)
        .set({
          status: 'cleaned',
          validRowCount: cleanedResult.cleanedRows.length,
          invalidRowCount: cleanedResult.qualityReport.invalidRecords,
          missingValueCount: cleanedResult.qualityReport.missingValues,
          duplicateCount: cleanedResult.qualityReport.duplicateRecords,
          qualityReportJson: JSON.stringify(cleanedResult.qualityReport),
          cleaningLogJson: JSON.stringify(cleanedResult.cleaningLog),
          cleanedRowsJson: JSON.stringify(cleanedResult.cleanedRows),
          cleanedAt: new Date(),
        })
        .where(eq(datasets.id, ds.id))
        .returning();

      await ingestCleanedRowsToSql(biz.id, ds.id, cleanedResult.cleanedRows);

      return res.json({
        dataset: mapDatasetSummary(updated),
        qualityReport: cleanedResult.qualityReport,
        cleaningLog: cleanedResult.cleaningLog,
        cleanedPreview: cleanedResult.cleanedRows.slice(0, 15),
      });
    } catch (err) {
      console.error('Clean dataset error:', err);
      return res.status(500).json({ error: 'Failed to apply data cleaning operations.' });
    }
  }
);

app.get(
  '/api/businesses/:businessId/datasets/:datasetId/download-cleaned',
  requireAuth,
  async (req: AuthRequest, res) => {
    try {
      const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
      if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

      const datasetId = Number(req.params.datasetId);
      const format = req.query.format === 'xlsx' ? 'xlsx' : 'csv';
      const [ds] = await db
        .select()
        .from(datasets)
        .where(and(eq(datasets.id, datasetId), eq(datasets.businessId, biz.id)))
        .limit(1);
      if (!ds) return res.status(404).json({ error: 'Dataset not found.' });

      const cleanedRows = JSON.parse(ds.cleanedRowsJson || '[]') as Record<string, unknown>[];
      const safeName = ds.name.replace(/[^a-z0-9_-]/gi, '_').toLowerCase() || 'salesnova_cleaned';

      if (format === 'xlsx') {
        const wb = new ExcelJS.Workbook();
        const ws = wb.addWorksheet('Cleaned Data');
        if (cleanedRows.length > 0) {
          const cols = Object.keys(cleanedRows[0]);
          ws.addRow(cols);
          for (const row of cleanedRows) {
            ws.addRow(cols.map((c) => (typeof row[c] === 'string' ? sanitizeCsvCell(row[c]) : row[c] ?? '')));
          }
        }
        const buf = await wb.xlsx.writeBuffer();
        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}_cleaned.xlsx"`);
        return res.send(Buffer.from(buf));
      }

      const safeRows = cleanedRows.map((row) => {
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(row)) {
          out[k] = sanitizeCsvCell(v);
        }
        return out;
      });
      const csv = Papa.unparse(safeRows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}_cleaned.csv"`);
      return res.send(csv);
    } catch (err) {
      console.error('Download cleaned error:', err);
      return res.status(500).json({ error: 'Failed to export cleaned dataset.' });
    }
  }
);

// ============================================================================
// Core Business Analytics & Orders Routes
// ============================================================================
app.get('/api/businesses/:businessId/analytics', requireAuth, async (req: AuthRequest, res) => {
  try {
    const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
    if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

    const filters = parseFilters(req.query);
    const datasetId = req.query.datasetId ? Number(req.query.datasetId) : undefined;
    const analytics = await computeBusinessAnalytics(biz.id, filters, datasetId);
    return res.json(analytics);
  } catch (err) {
    console.error('Analytics query error:', err);
    return res.status(500).json({ error: 'Failed to compute sales analytics.' });
  }
});

app.get('/api/businesses/:businessId/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
    if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

    const result = await getOrdersTransactions(biz.id, {
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      region: typeof req.query.region === 'string' ? req.query.region : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      sortBy: typeof req.query.sortBy === 'string' ? req.query.sortBy : 'orderDate',
      sortDir: req.query.sortDir === 'asc' ? 'asc' : 'desc',
      page: req.query.page ? Number(req.query.page) : 1,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : 20,
      datasetId: req.query.datasetId ? Number(req.query.datasetId) : undefined,
    });
    return res.json(result);
  } catch (err) {
    console.error('Orders query error:', err);
    return res.status(500).json({ error: 'Failed to load orders and transactions.' });
  }
});

// ============================================================================
// SQL Analytics Routes (Read-Only, Tenant-Isolated Sandbox)
// ============================================================================
app.get('/api/sql/presets', requireAuth, (_req, res) => {
  res.json({ presets: SQL_PRESETS });
});

app.post('/api/businesses/:businessId/sql/execute', requireAuth, async (req: AuthRequest, res) => {
  try {
    const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
    if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

    const activeDs = await getActiveDatasetForBusiness(biz.id);
    if (!activeDs) {
      return res.status(400).json({
        error: 'No active dataset found. Upload a dataset or load the sample dataset first.',
      });
    }

    const sqlText = String(req.body?.sql || '');
    const result = await executeScopedAnalyticsSql(biz.id, activeDs.id, sqlText);
    return res.json(result);
  } catch (err) {
    return res.status(400).json({
      error: err instanceof Error ? err.message : 'SQL execution failed.',
    });
  }
});

// ============================================================================
// Gemini AI Business Assistant Routes (Server-Side @google/genai)
// ============================================================================
app.post('/api/businesses/:businessId/ai/insights', requireAuth, async (req: AuthRequest, res) => {
  try {
    const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
    if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

    const filters = parseFilters(req.body?.filters || {});
    const analytics = await computeBusinessAnalytics(biz.id, filters);
    if (!analytics.hasData) {
      return res.status(400).json({
        error: 'Upload a sales dataset or load the demo dataset before generating AI business insights.',
      });
    }

    const insights = await generateExecutiveInsights(biz.name, biz.currency, analytics);
    return res.json({ insights, generatedAt: new Date().toISOString() });
  } catch (err) {
    console.error('Gemini insights error:', err);
    const msg = err instanceof Error ? err.message : 'Failed to generate AI insights.';
    return res.status(502).json({ error: msg });
  }
});

app.post('/api/businesses/:businessId/ai/ask', requireAuth, async (req: AuthRequest, res) => {
  try {
    const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
    if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

    const question = String(req.body?.question || '').trim();
    if (!question) {
      return res.status(400).json({ error: 'Please enter a business question.' });
    }

    const filters = parseFilters(req.body?.filters || {});
    const history = Array.isArray(req.body?.history) ? req.body.history : [];
    const analytics = await computeBusinessAnalytics(biz.id, filters);

    if (!analytics.hasData) {
      return res.status(400).json({
        error: 'Please upload a dataset or load the demo dataset so SALESNOVA AI can analyze your real numbers.',
      });
    }

    const result = await askBusinessAssistant(biz.name, biz.currency, analytics, question, history);
    return res.json(result);
  } catch (err) {
    console.error('Gemini ask error:', err);
    const msg = err instanceof Error ? err.message : 'Unable to reach Gemini AI service.';
    return res.status(502).json({ error: msg });
  }
});

// ============================================================================
// Server-Side Excel (.xlsx) Report Generator (ExcelJS)
// ============================================================================
app.post('/api/businesses/:businessId/reports/export-xlsx', requireAuth, async (req: AuthRequest, res) => {
  try {
    const biz = await verifyBusinessOwnership(req.user!.id, String(req.params.businessId));
    if (!biz) return res.status(404).json({ error: 'Business workspace not found.' });

    const filename = String(req.body?.filename || 'salesnova_report.xlsx').replace(/[^a-z0-9._-]/gi, '_');
    const summaryRows = Array.isArray(req.body?.summaryRows) ? req.body.summaryRows : [];
    const dataRows = Array.isArray(req.body?.dataRows) ? req.body.dataRows : [];

    const wb = new ExcelJS.Workbook();
    const wsSummary = wb.addWorksheet('Summary');
    for (const row of summaryRows) {
      if (Array.isArray(row)) {
        wsSummary.addRow(row.map((c) => (typeof c === 'string' ? sanitizeCsvCell(c) : c ?? '')));
      }
    }
    const wsData = wb.addWorksheet('Detailed Data');
    for (const row of dataRows) {
      if (Array.isArray(row)) {
        wsData.addRow(row.map((c) => (typeof c === 'string' ? sanitizeCsvCell(c) : c ?? '')));
      }
    }

    const buf = await wb.xlsx.writeBuffer();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(Buffer.from(buf));
  } catch (err) {
    console.error('Export XLSX report error:', err);
    return res.status(500).json({ error: 'Failed to generate Excel report.' });
  }
});

// Multer error handler
app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ) => {
    if (err) {
      return res.status(400).json({ error: err.message || 'Invalid request.' });
    }
    next();
  }
);

// ============================================================================
// Vite Dev Middleware / Production Static Serving
// ============================================================================
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`\n  SALESNOVA server is running:`);
    console.log(`  ➜  Local:   http://localhost:${PORT}`);
    console.log(`  ➜  Network: http://0.0.0.0:${PORT}`);
    if (!process.env.SQL_HOST) {
      console.log(`  ℹ  Local tip: Copy .env.example to .env and set SQL_HOST, SQL_DB_NAME, SQL_USER, SQL_PASSWORD for PostgreSQL.`);
    }
    console.log('');
  });
}

startServer().catch((err) => {
  console.error('Failed to start SALESNOVA server:', err);
  process.exit(1);
});
