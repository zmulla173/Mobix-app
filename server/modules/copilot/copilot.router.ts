import { Router } from 'express';
import {
  buildCopilotContextFromDataset,
  COPILOT_SUGGESTED_QUESTIONS,
  type CopilotContextPayload,
  type CopilotHistoryTurn,
  type CopilotPeriodSnapshot,
} from '../../../src/lib/copilotTypes.ts';
import { AppError } from '../../middleware/errors.ts';
import { createRateLimiter } from '../../middleware/rateLimit.ts';
import { auditStore } from '../audit/audit.store.ts';
import { buildServerBiDataset } from '../bi/bi.dataset.ts';
import { requireAdminPermission } from '../demo/firebaseAdminVerify.ts';
import { runAdminCopilotQuery } from './copilot.ai.ts';

export const copilotRouter = Router();
const requireCopilotAdmin = requireAdminPermission('report:read_sales');

const copilotRateLimit = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 12,
  keyPrefix: 'admin-copilot',
});

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(-1e12, Math.min(1e12, n)) : fallback;
}

function optNum(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.max(-1e12, Math.min(1e12, n)) : null;
}

function str(v: unknown, max: number, fallback = ''): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : fallback;
}

function sanitizePeriodSnapshot(raw: unknown, fallbackLabel: string): CopilotPeriodSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const fin = (obj.financials ?? {}) as Record<string, unknown>;
  const cnt = (obj.counts ?? {}) as Record<string, unknown>;

  return {
    label: str(obj.label, 80, fallbackLabel),
    startDate: str(obj.startDate, 10, ''),
    endDate: str(obj.endDate, 10, ''),
    prevStartDate: str(obj.prevStartDate, 10, ''),
    prevEndDate: str(obj.prevEndDate, 10, ''),
    dayCount: Math.max(1, Math.min(2000, Math.round(num(obj.dayCount, 30)))),
    isEmpty: Boolean(obj.isEmpty),
    financials: {
      gmvInr: num(fin.gmvInr),
      prevGmvInr: num(fin.prevGmvInr),
      gmvDeltaPct: optNum(fin.gmvDeltaPct),
      netPlatformRevenueInr: optNum(fin.netPlatformRevenueInr),
      prevNetPlatformRevenueInr: optNum(fin.prevNetPlatformRevenueInr),
      netRevenueDeltaPct: optNum(fin.netRevenueDeltaPct),
      revenueStatus: fin.revenueStatus === 'configured' ? 'configured' : 'TBD',
      commissionRatePct: optNum(fin.commissionRatePct),
      refundsInr: num(fin.refundsInr),
      prevRefundsInr: num(fin.prevRefundsInr),
      refundsDeltaPct: optNum(fin.refundsDeltaPct),
      estimatedProfitInr: optNum(fin.estimatedProfitInr),
      prevEstimatedProfitInr: optNum(fin.prevEstimatedProfitInr),
      profitStatus: fin.profitStatus === 'configured' ? 'configured' : 'TBD',
      avgOrderValueInr: num(fin.avgOrderValueInr),
      prevAvgOrderValueInr: num(fin.prevAvgOrderValueInr),
      aovDeltaPct: optNum(fin.aovDeltaPct),
    },
    counts: {
      orders: Math.round(num(cnt.orders)),
      prevOrders: Math.round(num(cnt.prevOrders)),
      ordersDeltaPct: optNum(cnt.ordersDeltaPct),
      confirmedOrders: Math.round(num(cnt.confirmedOrders)),
      prevConfirmedOrders: Math.round(num(cnt.prevConfirmedOrders)),
      confirmedOrdersDeltaPct: optNum(cnt.confirmedOrdersDeltaPct),
      pendingOrders: Math.round(num(cnt.pendingOrders)),
      prevPendingOrders: Math.round(num(cnt.prevPendingOrders)),
      cancelledOrders: Math.round(num(cnt.cancelledOrders)),
      prevCancelledOrders: Math.round(num(cnt.prevCancelledOrders)),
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
    brands: Array.isArray(obj.brands)
      ? obj.brands
          .filter((b): b is Record<string, unknown> => Boolean(b && typeof b === 'object'))
          .slice(0, 10)
          .map((b) => ({
            brand: str(b.brand, 64, 'Unknown'),
            unitsSold: Math.round(num(b.unitsSold)),
            gmvInr: num(b.gmvInr),
            orderCount: Math.round(num(b.orderCount)),
            activeListings: Math.round(num(b.activeListings)),
            avgPriceInr: num(b.avgPriceInr),
          }))
      : [],
    topProducts: Array.isArray(obj.topProducts)
      ? obj.topProducts
          .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
          .slice(0, 10)
          .map((p) => ({
            title: str(p.title, 90, 'Smartphone'),
            brand: str(p.brand, 48, 'Unknown'),
            sellerName: str(p.sellerName, 64, 'Seller'),
            unitsSold: Math.round(num(p.unitsSold)),
            gmvInr: num(p.gmvInr),
            avgUnitPriceInr: num(p.avgUnitPriceInr),
          }))
      : [],
    topSellers: Array.isArray(obj.topSellers)
      ? obj.topSellers
          .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
          .slice(0, 10)
          .map((s) => ({
            sellerName: str(s.sellerName, 64, 'Seller'),
            orderCount: Math.round(num(s.orderCount)),
            unitsSold: Math.round(num(s.unitsSold)),
            gmvInr: num(s.gmvInr),
            activeListings: Math.round(num(s.activeListings)),
          }))
      : [],
    orderStatusBreakdown: Array.isArray(obj.orderStatusBreakdown)
      ? obj.orderStatusBreakdown
          .filter((st): st is Record<string, unknown> => Boolean(st && typeof st === 'object'))
          .slice(0, 12)
          .map((st) => ({
            status: str(st.status, 40, 'unknown'),
            label: str(st.label, 50, 'Unknown'),
            count: Math.round(num(st.count)),
          }))
      : [],
    series: Array.isArray(obj.series)
      ? obj.series
          .filter((pt): pt is Record<string, unknown> => Boolean(pt && typeof pt === 'object'))
          .slice(-31)
          .map((pt) => ({
            label: str(pt.label, 24, ''),
            gmvInr: num(pt.gmvInr),
            prevGmvInr: num(pt.prevGmvInr),
            revenueInr: num(pt.revenueInr),
            refundsInr: num(pt.refundsInr),
            orders: Math.round(num(pt.orders)),
            confirmedOrders: Math.round(num(pt.confirmedOrders)),
            cumulativeCustomers: Math.round(num(pt.cumulativeCustomers)),
            cumulativeSellers: Math.round(num(pt.cumulativeSellers)),
          }))
      : [],
  };
}

function sanitizeIncomingContext(raw: unknown): CopilotContextPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const monthly = sanitizePeriodSnapshot(obj.monthly, 'This Month');
  const last30Days = sanitizePeriodSnapshot(obj.last30Days, 'Last 30 Days');
  const last7Days = sanitizePeriodSnapshot(obj.last7Days, 'Last 7 Days');
  if (!monthly || !last30Days || !last7Days) return null;

  return {
    sourceLabel: str(obj.sourceLabel, 80, 'Cloud Firestore (Live)'),
    isDemoPreview: Boolean(obj.isDemoPreview),
    generatedAt: str(obj.generatedAt, 40, new Date().toISOString()),
    monthly,
    last30Days,
    last7Days,
    underperformingProducts: Array.isArray(obj.underperformingProducts)
      ? obj.underperformingProducts
          .filter((u): u is Record<string, unknown> => Boolean(u && typeof u === 'object'))
          .slice(0, 8)
          .map((u) => ({
            title: str(u.title, 90, 'Listing'),
            brand: str(u.brand, 48, 'Unknown'),
            sellerName: str(u.sellerName, 64, 'Seller'),
            priceInr: num(u.priceInr),
            stockQty: Math.round(num(u.stockQty)),
            unitsSold: Math.round(num(u.unitsSold)),
            daysListed: Math.round(num(u.daysListed)),
          }))
      : [],
    pendingReturnsCount: Math.round(num(obj.pendingReturnsCount)),
  };
}

function sanitizeHistory(raw: unknown): CopilotHistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .slice(-8)
    .map((item) => ({
      role: item.role === 'assistant' ? ('assistant' as const) : ('user' as const),
      content: str(item.content, 600),
    }))
    .filter((turn) => turn.content.length > 0);
}

/**
 * GET /api/v1/admin/copilot/suggestions
 * Returns curated starter prompts for the AI Admin Copilot.
 */
copilotRouter.get('/admin/copilot/suggestions', requireCopilotAdmin, (_req, res) => {
  res.json({ suggestions: COPILOT_SUGGESTED_QUESTIONS });
});

/**
 * POST /api/v1/admin/copilot/chat
 * Strictly read-only admin analytics chat grounded in live backend stores
 * (when dataSource === 'server_api' or no context snapshot is provided) or
 * sanitized, PII-free BI aggregates loaded by the verified Admin client.
 */
copilotRouter.post('/admin/copilot/chat', copilotRateLimit, requireCopilotAdmin, async (req, res, next) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const question = str(body.question, 500);
  if (!question) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Please enter a question for the AI Admin Copilot.'));
    return;
  }

  const dataSourceRaw = str(body.dataSource, 20, 'server_api');
  const history = sanitizeHistory(body.history);

  let context: CopilotContextPayload | null = null;
  if (dataSourceRaw === 'firestore' || dataSourceRaw === 'demo_preview') {
    context = sanitizeIncomingContext(body.context);
    if (!context) {
      next(
        new AppError(
          400,
          'VALIDATION_ERROR',
          'A valid PII-free analytics context payload is required for this data source.'
        )
      );
      return;
    }
  } else {
    // Server API mode: always read directly from authoritative Express stores (read-only).
    const commissionRatePct =
      body.commissionRatePct !== undefined && body.commissionRatePct !== null
        ? optNum(body.commissionRatePct)
        : null;
    const costPerOrderMinor =
      body.costPerOrderMinor !== undefined && body.costPerOrderMinor !== null
        ? optNum(body.costPerOrderMinor)
        : null;
    const fixedCostMinor =
      body.fixedCostMinor !== undefined && body.fixedCostMinor !== null
        ? optNum(body.fixedCostMinor)
        : null;

    context = buildCopilotContextFromDataset({
      dataset: buildServerBiDataset(),
      financialConfig: {
        commissionRatePct:
          commissionRatePct !== null && commissionRatePct >= 0 && commissionRatePct <= 100
            ? commissionRatePct
            : null,
        costPerOrderMinor:
          costPerOrderMinor !== null && costPerOrderMinor >= 0 ? costPerOrderMinor : null,
        fixedCostMinor: fixedCostMinor !== null && fixedCostMinor >= 0 ? fixedCostMinor : null,
      },
      sourceLabel: 'Express Backend Stores (Live)',
      isDemoPreview: false,
    });
  }

  const response = await runAdminCopilotQuery({
    question,
    history,
    context,
  });

  auditStore.record({
    actorId: req.auth?.userId ?? 'firebase_admin',
    actorRole: req.auth?.role ?? ('admin' as never),
    action: 'copilot:query',
    resourceType: 'ai_copilot',
    resourceId: context.isDemoPreview ? 'demo_preview' : dataSourceRaw,
    outcome: 'success',
    requestId: req.requestId,
  });

  res.json({ response });
});
