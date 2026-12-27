import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  type AnonymizedBiSnapshot,
  type BiDataset,
  type BiFinancialConfig,
  type BiOrderItem,
  type BiReportMetrics,
  type BiSummaryCadence,
  DEFAULT_BI_FINANCIAL_CONFIG,
} from '../lib/biAnalytics.ts';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type { CurrencyCode, OrderStatus, PaymentStatus, ReturnStatus } from '../types/domain.ts';
import { timestampToIso } from './firestorePayload.ts';

const READ_LIMIT = 250;
const BI_CONFIG_COLLECTION = 'biConfig';
const BI_REPORTS_COLLECTION = 'biReports';

export interface BiAiSummaryPayload {
  cadence: BiSummaryCadence;
  title: string;
  executiveSummary: string;
  highlights: string[];
  watchouts: string[];
  nextActions: string[];
  provider: 'gemini' | 'deterministic_fallback';
  model: string | null;
  cached: boolean;
  notice: string | null;
  generatedAt: string;
}

export interface BiAiInsightsPayload {
  headline: string;
  trends: Array<{ title: string; detail: string; sentiment: 'positive' | 'neutral' | 'attention' }>;
  recommendations: Array<{ priority: 'high' | 'medium' | 'low'; action: string; rationale: string }>;
  provider: 'gemini' | 'deterministic_fallback';
  model: string | null;
  cached: boolean;
  notice: string | null;
  generatedAt: string;
}

export interface SavedBiReportRecord {
  id: string;
  cadence: BiSummaryCadence;
  periodLabel: string;
  startDate: string;
  endDate: string;
  title: string;
  executiveSummary: string;
  gmvInr: number;
  confirmedOrders: number;
  provider: 'gemini' | 'deterministic_fallback';
  createdBy: string;
  createdAt: string;
}

export interface FirestoreBiLoadResult {
  dataset: BiDataset;
  truncatedCollections: string[];
  loadedCounts: {
    orders: number;
    payments: number;
    returns: number;
    users: number;
    sellers: number;
    listings: number;
  };
  errors: string[];
}

function asCurrency(val: unknown): CurrencyCode {
  if (val === 'USD' || val === 'GBP' || val === 'AED' || val === 'SGD') return val;
  return 'INR';
}

function asOrderStatus(val: unknown): OrderStatus {
  const allowed: OrderStatus[] = [
    'pending_payment',
    'confirmed',
    'packed',
    'shipped',
    'out_for_delivery',
    'delivered',
    'cancelled',
    'return_requested',
    'returned',
  ];
  return allowed.includes(val as OrderStatus) ? (val as OrderStatus) : 'pending_payment';
}

function asPaymentStatus(val: unknown): PaymentStatus {
  if (val === 'succeeded' || val === 'failed' || val === 'refunded') return val;
  return 'pending';
}

function asReturnStatus(val: unknown): ReturnStatus {
  const allowed: ReturnStatus[] = [
    'requested',
    'under_review',
    'accepted',
    'rejected',
    'pickup_scheduled',
    'refunded',
  ];
  return allowed.includes(val as ReturnStatus) ? (val as ReturnStatus) : 'requested';
}

/**
 * Loads bounded one-time snapshots from Cloud Firestore (zero polling / onSnapshot).
 * Strictly queries `phones` (real listings) and NEVER mixes in `demoListings`.
 */
export async function loadFirestoreBiDataset(): Promise<FirestoreBiLoadResult> {
  const truncatedCollections: string[] = [];
  const errors: string[] = [];

  async function safeFetch(name: string): Promise<Array<Record<string, unknown>>> {
    try {
      const snap = await getDocs(query(collection(db, name), limit(READ_LIMIT)));
      if (snap.docs.length >= READ_LIMIT) truncatedCollections.push(name);
      return snap.docs.map((d) => ({ ...(d.data() as Record<string, unknown>), id: d.id }));
    } catch (err) {
      errors.push(`${name}: ${err instanceof Error ? err.message : 'Unable to read collection'}`);
      return [];
    }
  }

  const [rawOrders, rawPayments, rawReturns, rawUsers, rawSellers, rawPhones] = await Promise.all([
    safeFetch('orders'),
    safeFetch('payments'),
    safeFetch('returns'),
    safeFetch('users'),
    safeFetch('sellerProfiles'),
    safeFetch('phones'),
  ]);

  const orders = rawOrders.map((d) => {
    const rawItems = Array.isArray(d.items) ? d.items : [];
    const items: BiOrderItem[] = rawItems
      .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
      .map((i) => {
        const unitPriceObj = i.unitPrice as Record<string, unknown> | undefined;
        const unitMinor =
          typeof i.unitPriceMinor === 'number'
            ? i.unitPriceMinor
            : typeof unitPriceObj?.amountMinor === 'number'
              ? unitPriceObj.amountMinor
              : 0;
        return {
          phoneId: String(i.phoneId ?? ''),
          titleSnapshot: String(i.titleSnapshot ?? i.title ?? 'Smartphone'),
          unitPriceMinor: Math.max(0, Math.round(unitMinor)),
          quantity: Math.max(1, Math.round(Number(i.quantity ?? 1))),
        };
      });

    return {
      id: String(d.id),
      status: asOrderStatus(d.status),
      totalMinor: Math.max(0, Math.round(Number(d.totalMinor ?? 0))),
      currency: asCurrency(d.currency),
      userId: String(d.userId ?? ''),
      items,
      createdAt: timestampToIso(d.createdAt),
    };
  });

  const payments = rawPayments.map((d) => ({
    id: String(d.id),
    orderId: typeof d.orderId === 'string' ? d.orderId : null,
    amountMinor: Math.max(0, Math.round(Number(d.amountMinor ?? 0))),
    currency: asCurrency(d.currency),
    status: asPaymentStatus(d.status),
    createdAt: timestampToIso(d.createdAt),
  }));

  const returns = rawReturns.map((d) => ({
    id: String(d.id),
    orderId: String(d.orderId ?? ''),
    status: asReturnStatus(d.status),
    createdAt: timestampToIso(d.createdAt),
  }));

  const users = rawUsers.map((d) => ({
    id: String(d.id),
    role: String(d.role ?? 'buyer'),
    isActive: d.isActive !== false,
    createdAt: timestampToIso(d.createdAt),
  }));

  const sellers = rawSellers.map((d) => ({
    id: String(d.userId ?? d.id),
    displayName: String(d.businessName || d.fullName || 'Seller'),
    sellerType: String(d.sellerType ?? 'individual_seller'),
    approvalStatus: (d.approvalStatus ?? 'pending') as
      | 'pending'
      | 'approved'
      | 'rejected'
      | 'needs_info',
    createdAt: timestampToIso(d.createdAt),
  }));

  const listings = rawPhones
    .filter((d) => d.isMockData !== true && d.isDemo !== true)
    .map((d) => {
      const priceObj = (d.price ?? {}) as Record<string, unknown>;
      const sellerObj = (d.seller ?? {}) as Record<string, unknown>;
      return {
        id: String(d.id),
        brand: String(d.brand ?? 'Unknown'),
        title: String(d.title ?? 'Smartphone'),
        priceMinor: Math.max(0, Math.round(Number(priceObj.amountMinor ?? 0))),
        currency: asCurrency(priceObj.currency),
        status: String(d.status ?? 'pending_review'),
        stockQty: Math.max(0, Math.round(Number(d.stockQty ?? 0))),
        sellerId: String(d.sellerId ?? sellerObj.id ?? 'unknown'),
        sellerName: String(sellerObj.displayName ?? 'Marketplace Seller'),
        isDemo: false,
        createdAt: timestampToIso(d.createdAt),
      };
    });

  return {
    dataset: { orders, payments, returns, users, sellers, listings },
    truncatedCollections,
    loadedCounts: {
      orders: orders.length,
      payments: payments.length,
      returns: returns.length,
      users: users.length,
      sellers: sellers.length,
      listings: listings.length,
    },
    errors,
  };
}

/* ---------------- Admin BI Config Persistence (Firestore biConfig/default) ---------------- */

export async function loadBiFinancialConfig(): Promise<BiFinancialConfig> {
  try {
    const snap = await getDoc(doc(db, BI_CONFIG_COLLECTION, 'default'));
    if (!snap.exists()) return { ...DEFAULT_BI_FINANCIAL_CONFIG };
    const data = snap.data() as Record<string, unknown>;
    return {
      commissionRatePct:
        typeof data.commissionRatePct === 'number' && Number.isFinite(data.commissionRatePct)
          ? data.commissionRatePct
          : null,
      costPerOrderMinor:
        typeof data.costPerOrderMinor === 'number' && Number.isFinite(data.costPerOrderMinor)
          ? data.costPerOrderMinor
          : null,
      fixedCostMinor:
        typeof data.fixedCostMinor === 'number' && Number.isFinite(data.fixedCostMinor)
          ? data.fixedCostMinor
          : null,
    };
  } catch {
    return { ...DEFAULT_BI_FINANCIAL_CONFIG };
  }
}

export async function saveBiFinancialConfig(config: BiFinancialConfig): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin sign-in is required to save BI financial settings.');
  const path = `${BI_CONFIG_COLLECTION}/default`;
  try {
    await setDoc(doc(db, BI_CONFIG_COLLECTION, 'default'), {
      id: 'default',
      commissionRatePct: config.commissionRatePct,
      costPerOrderMinor: config.costPerOrderMinor,
      fixedCostMinor: config.fixedCostMinor,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

/* ---------------- Saved AI Business Reports (Firestore biReports) ---------------- */

export async function listSavedBiReports(): Promise<SavedBiReportRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, BI_REPORTS_COLLECTION), limit(25)));
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id ?? d.id),
          cadence: (data.cadence ?? 'daily') as BiSummaryCadence,
          periodLabel: String(data.periodLabel ?? ''),
          startDate: String(data.startDate ?? ''),
          endDate: String(data.endDate ?? ''),
          title: String(data.title ?? ''),
          executiveSummary: String(data.executiveSummary ?? ''),
          gmvInr: Number(data.gmvInr ?? 0),
          confirmedOrders: Number(data.confirmedOrders ?? 0),
          provider:
            data.provider === 'gemini' ? ('gemini' as const) : ('deterministic_fallback' as const),
          createdBy: String(data.createdBy ?? ''),
          createdAt: timestampToIso(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function saveBiSummaryReport(
  summary: BiAiSummaryPayload,
  report: BiReportMetrics
): Promise<SavedBiReportRecord> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin sign-in is required to save reports.');
  const id = `birpt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `${BI_REPORTS_COLLECTION}/${id}`;
  const docPayload = {
    id,
    cadence: summary.cadence,
    periodLabel: report.range.label.slice(0, 80),
    startDate: report.range.startDate,
    endDate: report.range.endDate,
    title: summary.title.slice(0, 140),
    executiveSummary: summary.executiveSummary.slice(0, 1000),
    gmvInr: Math.round((report.financials.gmvMinor / 100) * 100) / 100,
    confirmedOrders: report.kpis.confirmedOrders.current,
    provider: summary.provider,
    createdBy: uid,
  };
  try {
    await setDoc(doc(db, BI_REPORTS_COLLECTION, id), {
      ...docPayload,
      createdAt: serverTimestamp(),
    });
    return {
      ...docPayload,
      createdAt: new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteSavedBiReport(id: string): Promise<void> {
  const path = `${BI_REPORTS_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, BI_REPORTS_COLLECTION, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

/* ---------------- Backend Express Admin BI API Clients ---------------- */

async function getAdminBearerHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Verified Admin Google sign-in is required.');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function requestBiAiSummary(
  cadence: BiSummaryCadence,
  snapshot: AnonymizedBiSnapshot,
  signal?: AbortSignal
): Promise<BiAiSummaryPayload> {
  const headers = await getAdminBearerHeaders();
  const resp = await fetch('/api/v1/admin/bi/summary', {
    method: 'POST',
    headers,
    body: JSON.stringify({ cadence, snapshot }),
    signal,
  });
  const body = (await resp.json().catch(() => ({}))) as {
    summary?: BiAiSummaryPayload;
    message?: string;
    retryAfter?: number;
  };
  if (!resp.ok || !body.summary) {
    if (resp.status === 429) {
      throw new Error(
        `AI summary rate limit reached. Please wait ${body.retryAfter ?? 30}s and retry.`
      );
    }
    throw new Error(body.message || 'Unable to generate AI business summary.');
  }
  return body.summary;
}

export async function requestBiAiInsights(
  snapshot: AnonymizedBiSnapshot,
  signal?: AbortSignal
): Promise<BiAiInsightsPayload> {
  const headers = await getAdminBearerHeaders();
  const resp = await fetch('/api/v1/admin/bi/insights', {
    method: 'POST',
    headers,
    body: JSON.stringify({ snapshot }),
    signal,
  });
  const body = (await resp.json().catch(() => ({}))) as {
    insights?: BiAiInsightsPayload;
    message?: string;
    retryAfter?: number;
  };
  if (!resp.ok || !body.insights) {
    if (resp.status === 429) {
      throw new Error(
        `AI insights rate limit reached. Please wait ${body.retryAfter ?? 30}s and retry.`
      );
    }
    throw new Error(body.message || 'Unable to generate AI business insights.');
  }
  return body.insights;
}

export async function fetchServerBiMetrics(params: {
  preset: string;
  startDate?: string;
  endDate?: string;
  commissionRatePct?: number | null;
  costPerOrderMinor?: number | null;
  fixedCostMinor?: number | null;
}): Promise<BiReportMetrics> {
  const headers = await getAdminBearerHeaders();
  const qs = new URLSearchParams({ preset: params.preset });
  if (params.preset === 'custom' && params.startDate && params.endDate) {
    qs.set('startDate', params.startDate);
    qs.set('endDate', params.endDate);
  }
  if (params.commissionRatePct !== null && params.commissionRatePct !== undefined) {
    qs.set('commissionRatePct', String(params.commissionRatePct));
  }
  if (params.costPerOrderMinor !== null && params.costPerOrderMinor !== undefined) {
    qs.set('costPerOrderMinor', String(params.costPerOrderMinor));
  }
  if (params.fixedCostMinor !== null && params.fixedCostMinor !== undefined) {
    qs.set('fixedCostMinor', String(params.fixedCostMinor));
  }

  const resp = await fetch(`/api/v1/admin/bi/metrics?${qs.toString()}`, { headers });
  const body = (await resp.json().catch(() => ({}))) as {
    report?: BiReportMetrics;
    message?: string;
  };
  if (!resp.ok || !body.report) {
    throw new Error(body.message || 'Unable to load server BI metrics.');
  }
  return body.report;
}
