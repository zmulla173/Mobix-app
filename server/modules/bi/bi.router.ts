import { Router } from 'express';
import {
  computeBiReport,
  resolveBiDateRange,
  type AnonymizedBiSnapshot,
  type BiDatePreset,
  type BiSummaryCadence,
} from '../../../src/lib/biAnalytics.ts';
import { AppError } from '../../middleware/errors.ts';
import { createRateLimiter } from '../../middleware/rateLimit.ts';
import { auditStore } from '../audit/audit.store.ts';
import { requireAdminPermission } from '../demo/firebaseAdminVerify.ts';
import { generateBiInsights, generateBiSummary } from './bi.ai.ts';
import { buildServerBiDataset } from './bi.dataset.ts';

export const biRouter = Router();
const requireBiAdmin = requireAdminPermission('report:read_sales');

const biAiRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 15,
  keyPrefix: 'admin-bi-ai',
});

const ALLOWED_PRESETS = new Set<BiDatePreset>([
  'today',
  '7d',
  '30d',
  'monthly',
  'yearly',
  'custom',
]);
const ALLOWED_CADENCES = new Set<BiSummaryCadence>(['daily', 'weekly', 'monthly']);

function parseOptionalNumber(val: unknown, min: number, max: number): number | null {
  if (val === undefined || val === null || val === '') return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < min || num > max) return null;
  return num;
}

function sanitizeIncomingSnapshot(raw: unknown): AnonymizedBiSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const fin = (obj.financials ?? {}) as Record<string, unknown>;
  const cnt = (obj.counts ?? {}) as Record<string, unknown>;

  const num = (v: unknown, fallback = 0): number => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(-1e12, Math.min(1e12, n)) : fallback;
  };
  const optNum = (v: unknown): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(-1e12, Math.min(1e12, n)) : null;
  };
  const str = (v: unknown, max: number, fallback = ''): string =>
    typeof v === 'string' ? v.trim().slice(0, max) : fallback;

  const presetRaw = str(obj.preset, 20, '30d') as BiDatePreset;
  const preset: BiDatePreset = ALLOWED_PRESETS.has(presetRaw) ? presetRaw : '30d';

  const topBrands = Array.isArray(obj.topBrands)
    ? obj.topBrands
        .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
        .slice(0, 8)
        .map((b) => ({
          brand: str(b.brand, 64, 'Unknown'),
          unitsSold: Math.round(num(b.unitsSold)),
          gmvInr: num(b.gmvInr),
          activeListings: Math.round(num(b.activeListings)),
        }))
    : [];

  const topProducts = Array.isArray(obj.topProducts)
    ? obj.topProducts
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .slice(0, 6)
        .map((p) => ({
          title: str(p.title, 80, 'Smartphone'),
          brand: str(p.brand, 64, 'Unknown'),
          unitsSold: Math.round(num(p.unitsSold)),
          gmvInr: num(p.gmvInr),
        }))
    : [];

  const topSellerTiers = Array.isArray(obj.topSellerTiers)
    ? obj.topSellerTiers
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .slice(0, 5)
        .map((s, idx) => ({
          rank: Math.round(num(s.rank, idx + 1)),
          orderCount: Math.round(num(s.orderCount)),
          unitsSold: Math.round(num(s.unitsSold)),
          gmvInr: num(s.gmvInr),
        }))
    : [];

  const orderStatusBreakdown = Array.isArray(obj.orderStatusBreakdown)
    ? obj.orderStatusBreakdown
        .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
        .slice(0, 12)
        .map((s) => ({
          status: str(s.status, 40, 'unknown'),
          count: Math.round(num(s.count)),
        }))
    : [];

  return {
    periodLabel: str(obj.periodLabel, 80, 'Selected Period'),
    preset,
    startDate: str(obj.startDate, 10, ''),
    endDate: str(obj.endDate, 10, ''),
    dayCount: Math.max(1, Math.min(2000, Math.round(num(obj.dayCount, 30)))),
    currency: 'INR',
    isEmpty: Boolean(obj.isEmpty),
    financials: {
      gmvInr: num(fin.gmvInr),
      prevGmvInr: num(fin.prevGmvInr),
      gmvDeltaPct: optNum(fin.gmvDeltaPct),
      netPlatformRevenueInr: optNum(fin.netPlatformRevenueInr),
      revenueStatus: fin.revenueStatus === 'configured' ? 'configured' : 'TBD',
      commissionRatePct: optNum(fin.commissionRatePct),
      refundsInr: num(fin.refundsInr),
      prevRefundsInr: num(fin.prevRefundsInr),
      estimatedProfitInr: optNum(fin.estimatedProfitInr),
      profitStatus: fin.profitStatus === 'configured' ? 'configured' : 'TBD',
      avgOrderValueInr: num(fin.avgOrderValueInr),
    },
    counts: {
      orders: Math.round(num(cnt.orders)),
      prevOrders: Math.round(num(cnt.prevOrders)),
      confirmedOrders: Math.round(num(cnt.confirmedOrders)),
      pendingOrders: Math.round(num(cnt.pendingOrders)),
      cancelledOrders: Math.round(num(cnt.cancelledOrders)),
      refunds: Math.round(num(cnt.refunds)),
      newCustomers: Math.round(num(cnt.newCustomers)),
      prevNewCustomers: Math.round(num(cnt.prevNewCustomers)),
      totalCustomers: Math.round(num(cnt.totalCustomers)),
      newSellers: Math.round(num(cnt.newSellers)),
      prevNewSellers: Math.round(num(cnt.prevNewSellers)),
      totalSellers: Math.round(num(cnt.totalSellers)),
      approvedSellers: Math.round(num(cnt.approvedSellers)),
      pendingSellers: Math.round(num(cnt.pendingSellers)),
      activeListings: Math.round(num(cnt.activeListings)),
      totalRealListings: Math.round(num(cnt.totalRealListings)),
    },
    topBrands,
    topProducts,
    topSellerTiers,
    orderStatusBreakdown,
  };
}

/**
 * GET /api/v1/admin/bi/metrics
 * Admin-only aggregation from Express backend stores (honors date presets & custom dates).
 */
biRouter.get('/admin/bi/metrics', requireBiAdmin, (req, res, next) => {
  const presetRaw = String(req.query.preset ?? '30d').toLowerCase() as BiDatePreset;
  if (!ALLOWED_PRESETS.has(presetRaw)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Invalid date preset.'));
    return;
  }

  const resolved = resolveBiDateRange({
    preset: presetRaw,
    startDate: typeof req.query.startDate === 'string' ? req.query.startDate : undefined,
    endDate: typeof req.query.endDate === 'string' ? req.query.endDate : undefined,
  });

  if (resolved.error || !resolved.range) {
    next(new AppError(400, 'VALIDATION_ERROR', resolved.error ?? 'Invalid date range.'));
    return;
  }

  const report = computeBiReport({
    dataset: buildServerBiDataset(),
    range: resolved.range,
    financialConfig: {
      commissionRatePct: parseOptionalNumber(req.query.commissionRatePct, 0, 100),
      costPerOrderMinor: parseOptionalNumber(req.query.costPerOrderMinor, 0, 100_000_000),
      fixedCostMinor: parseOptionalNumber(req.query.fixedCostMinor, 0, 1_000_000_000),
    },
  });

  res.json({ report, source: 'server_api' });
});

/**
 * POST /api/v1/admin/bi/summary
 * Generates an executive daily/weekly/monthly business summary strictly from anonymized aggregates.
 */
biRouter.post('/admin/bi/summary', biAiRateLimit, requireBiAdmin, async (req, res, next) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const cadenceRaw = String(body.cadence ?? 'daily').toLowerCase() as BiSummaryCadence;
  if (!ALLOWED_CADENCES.has(cadenceRaw)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'cadence must be daily, weekly, or monthly.'));
    return;
  }

  const snapshot = sanitizeIncomingSnapshot(body.snapshot);
  if (!snapshot) {
    next(new AppError(400, 'VALIDATION_ERROR', 'A valid anonymized BI snapshot object is required.'));
    return;
  }

  const summary = await generateBiSummary(cadenceRaw, snapshot);
  auditStore.record({
    actorId: req.auth?.userId ?? 'firebase_admin',
    actorRole: req.auth?.role ?? ('admin' as never),
    action: `bi:generate_summary_${cadenceRaw}`,
    resourceType: 'bi_report',
    resourceId: `${snapshot.startDate}_${snapshot.endDate}`,
    outcome: 'success',
    requestId: req.requestId,
  });

  res.json({ summary });
});

/**
 * POST /api/v1/admin/bi/insights
 * Generates trend explanations and actionable improvement suggestions strictly from anonymized aggregates.
 */
biRouter.post('/admin/bi/insights', biAiRateLimit, requireBiAdmin, async (req, res, next) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const snapshot = sanitizeIncomingSnapshot(body.snapshot);
  if (!snapshot) {
    next(new AppError(400, 'VALIDATION_ERROR', 'A valid anonymized BI snapshot object is required.'));
    return;
  }

  const insights = await generateBiInsights(snapshot);
  auditStore.record({
    actorId: req.auth?.userId ?? 'firebase_admin',
    actorRole: req.auth?.role ?? ('admin' as never),
    action: 'bi:generate_insights',
    resourceType: 'bi_report',
    resourceId: `${snapshot.startDate}_${snapshot.endDate}`,
    outcome: 'success',
    requestId: req.requestId,
  });

  res.json({ insights });
});
