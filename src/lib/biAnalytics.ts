import type { CurrencyCode, OrderStatus, PaymentStatus, ReturnStatus } from '../types/domain.ts';

/**
 * Pure Business Intelligence analytics engine shared by:
 *  - Client AdminDashboard (aggregating live Cloud Firestore collections)
 *  - Server /api/v1/admin/bi/* endpoints (aggregating backend stores)
 *  - Unit tests
 *
 * Financial honesty rules:
 *  - Never fabricates production statistics or guesses commission/cost rates.
 *  - Clearly separates GMV, Platform Revenue (Commissions), Refunds, and Estimated Net Profit.
 *  - Excludes demoListings completely from real revenue, GMV, order, and profit calculations.
 */

export type BiDatePreset = 'today' | '7d' | '30d' | 'monthly' | 'yearly' | 'custom';
export type BiSummaryCadence = 'daily' | 'weekly' | 'monthly';

export interface BiDateRange {
  preset: BiDatePreset;
  startDate: string; // YYYY-MM-DD (UTC)
  endDate: string; // YYYY-MM-DD (UTC)
  startMs: number;
  endMs: number;
  prevStartDate: string;
  prevEndDate: string;
  prevStartMs: number;
  prevEndMs: number;
  dayCount: number;
  label: string;
}

export interface BiFinancialConfig {
  /** Marketplace commission rate percentage (0-100). Null = TBD (never guessed). */
  commissionRatePct: number | null;
  /** Optional operating cost per confirmed order in minor units (paise). Null = not configured. */
  costPerOrderMinor: number | null;
  /** Optional fixed period operating cost in minor units (paise). Null = not configured. */
  fixedCostMinor: number | null;
}

export const DEFAULT_BI_FINANCIAL_CONFIG: BiFinancialConfig = {
  commissionRatePct: null,
  costPerOrderMinor: null,
  fixedCostMinor: null,
};

export interface BiOrderItem {
  phoneId: string;
  titleSnapshot: string;
  unitPriceMinor: number;
  quantity: number;
  brand?: string;
  sellerId?: string;
  sellerName?: string;
}

export interface BiOrderRecord {
  id: string;
  status: OrderStatus;
  totalMinor: number;
  currency: CurrencyCode;
  userId: string;
  items: BiOrderItem[];
  createdAt: string;
}

export interface BiPaymentRecord {
  id: string;
  orderId: string | null;
  amountMinor: number;
  currency: CurrencyCode;
  status: PaymentStatus;
  createdAt: string;
}

export interface BiReturnRecord {
  id: string;
  orderId: string;
  status: ReturnStatus;
  createdAt: string;
}

export interface BiUserRecord {
  id: string;
  role: string;
  isActive: boolean;
  createdAt: string;
}

export interface BiSellerRecord {
  id: string;
  displayName: string;
  sellerType: string;
  approvalStatus: 'pending' | 'approved' | 'rejected' | 'needs_info' | 'verified';
  createdAt: string;
}

export interface BiListingRecord {
  id: string;
  brand: string;
  title: string;
  priceMinor: number;
  currency: CurrencyCode;
  status: string;
  stockQty: number;
  sellerId: string;
  sellerName: string;
  isDemo?: boolean;
  createdAt: string;
}

export interface BiDataset {
  orders: readonly BiOrderRecord[];
  payments: readonly BiPaymentRecord[];
  returns: readonly BiReturnRecord[];
  users: readonly BiUserRecord[];
  sellers: readonly BiSellerRecord[];
  listings: readonly BiListingRecord[];
}

export interface BiMetricValue {
  current: number;
  previous: number;
  /** Percentage delta vs previous period. Null when previous === 0 (never divides by zero). */
  deltaPct: number | null;
  deltaAbs: number;
}

export interface BiTimePoint {
  bucketKey: string;
  label: string;
  gmvMinor: number;
  prevGmvMinor: number;
  platformRevenueMinor: number;
  refundsMinor: number;
  ordersCount: number;
  confirmedOrdersCount: number;
  newCustomers: number;
  cumulativeCustomers: number;
  newSellers: number;
  cumulativeSellers: number;
}

export interface BiBrandStat {
  brand: string;
  unitsSold: number;
  gmvMinor: number;
  orderCount: number;
  activeListings: number;
  avgPriceMinor: number;
}

export interface BiProductStat {
  phoneId: string;
  title: string;
  brand: string;
  sellerName: string;
  unitsSold: number;
  gmvMinor: number;
  avgUnitPriceMinor: number;
}

export interface BiSellerStat {
  sellerId: string;
  sellerName: string;
  unitsSold: number;
  orderCount: number;
  gmvMinor: number;
  activeListings: number;
}

export interface BiStatusCount {
  status: string;
  label: string;
  count: number;
}

export interface BiReportMetrics {
  range: BiDateRange;
  financialConfig: BiFinancialConfig;
  currency: CurrencyCode;
  hasOtherCurrencies: boolean;
  gmvByCurrency: Record<string, number>;
  isEmpty: boolean;
  financials: {
    gmvMinor: number;
    prevGmvMinor: number;
    gmvDeltaPct: number | null;
    grossCommissionMinor: number;
    refundedCommissionMinor: number;
    netPlatformRevenueMinor: number;
    prevNetPlatformRevenueMinor: number;
    netRevenueDeltaPct: number | null;
    revenueStatus: 'configured' | 'TBD';
    refundsMinor: number;
    prevRefundsMinor: number;
    refundsDeltaPct: number | null;
    operatingCostMinor: number;
    estimatedProfitMinor: number | null;
    prevEstimatedProfitMinor: number | null;
    profitDeltaPct: number | null;
    profitStatus: 'configured' | 'TBD';
    avgOrderValueMinor: number;
    prevAvgOrderValueMinor: number;
    aovDeltaPct: number | null;
  };
  kpis: {
    orders: BiMetricValue;
    confirmedOrders: BiMetricValue;
    pendingOrders: BiMetricValue;
    cancelledOrders: BiMetricValue;
    refundCount: BiMetricValue;
    customers: BiMetricValue; // new customers in period
    totalCustomers: number; // cumulative through range.endMs
    sellers: BiMetricValue; // new sellers in period
    totalSellers: number; // cumulative through range.endMs
    approvedSellers: number;
    pendingSellers: number;
    listingsCreated: BiMetricValue;
    activeListings: number; // live available real listings (snapshot)
    totalRealListings: number;
  };
  series: BiTimePoint[];
  orderStatusBreakdown: BiStatusCount[];
  brands: BiBrandStat[];
  topProducts: BiProductStat[];
  topSellers: BiSellerStat[];
  generatedAt: string;
}

/** Strict anonymized payload sent to Gemini AI (zero PII: no emails, IDs, phones, names, addresses). */
export interface AnonymizedBiSnapshot {
  periodLabel: string;
  preset: BiDatePreset;
  startDate: string;
  endDate: string;
  dayCount: number;
  currency: CurrencyCode;
  isEmpty: boolean;
  financials: {
    gmvInr: number;
    prevGmvInr: number;
    gmvDeltaPct: number | null;
    netPlatformRevenueInr: number | null;
    revenueStatus: 'configured' | 'TBD';
    commissionRatePct: number | null;
    refundsInr: number;
    prevRefundsInr: number;
    estimatedProfitInr: number | null;
    profitStatus: 'configured' | 'TBD';
    avgOrderValueInr: number;
  };
  counts: {
    orders: number;
    prevOrders: number;
    confirmedOrders: number;
    pendingOrders: number;
    cancelledOrders: number;
    refunds: number;
    newCustomers: number;
    prevNewCustomers: number;
    totalCustomers: number;
    newSellers: number;
    prevNewSellers: number;
    totalSellers: number;
    approvedSellers: number;
    pendingSellers: number;
    activeListings: number;
    totalRealListings: number;
  };
  topBrands: Array<{ brand: string; unitsSold: number; gmvInr: number; activeListings: number }>;
  topProducts: Array<{ title: string; brand: string; unitsSold: number; gmvInr: number }>;
  topSellerTiers: Array<{ rank: number; orderCount: number; unitsSold: number; gmvInr: number }>;
  orderStatusBreakdown: Array<{ status: string; count: number }>;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CUSTOM_RANGE_DAYS = 1827; // ~5 years

export const CONFIRMED_ORDER_STATUSES = new Set<OrderStatus>([
  'confirmed',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
]);

const STAFF_ROLES = new Set([
  'admin',
  'super_admin',
  'developer',
  'support_agent',
  'moderator',
  'inspection_partner',
]);

const STATUS_LABELS: Record<string, string> = {
  pending_payment: 'Pending Payment',
  confirmed: 'Confirmed',
  packed: 'Packed',
  shipped: 'Shipped',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
  return_requested: 'Return Requested',
  returned: 'Returned',
};

function toIsoDateUtc(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function parseUtcDateStart(dateStr: string): number | null {
  if (!ISO_DATE_RE.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const ms = Date.UTC(y, m - 1, d, 0, 0, 0, 0);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return ms;
}

function safeMs(iso: string): number {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function calcDeltaPct(current: number, previous: number): number | null {
  if (!Number.isFinite(previous) || previous === 0) return null;
  return Math.round(((current - previous) / Math.abs(previous)) * 1000) / 10;
}

function makeMetric(current: number, previous: number): BiMetricValue {
  return {
    current,
    previous,
    deltaAbs: current - previous,
    deltaPct: calcDeltaPct(current, previous),
  };
}

export function resolveBiDateRange(params: {
  preset: BiDatePreset;
  startDate?: string;
  endDate?: string;
  nowMs?: number;
}): { range?: BiDateRange; error?: string } {
  const nowMs = params.nowMs ?? Date.now();
  const now = new Date(nowMs);
  const todayStartMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0);
  const todayEndMs = todayStartMs + DAY_MS - 1;

  let startMs = todayStartMs;
  let endMs = todayEndMs;
  let label = 'Today';

  if (params.preset === 'today') {
    startMs = todayStartMs;
    endMs = todayEndMs;
    label = 'Today';
  } else if (params.preset === '7d') {
    startMs = todayStartMs - 6 * DAY_MS;
    endMs = todayEndMs;
    label = 'Last 7 Days';
  } else if (params.preset === '30d') {
    startMs = todayStartMs - 29 * DAY_MS;
    endMs = todayEndMs;
    label = 'Last 30 Days';
  } else if (params.preset === 'monthly') {
    startMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1, 0, 0, 0, 0);
    endMs = todayEndMs;
    label = `This Month (${now.toLocaleString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' })})`;
  } else if (params.preset === 'yearly') {
    startMs = Date.UTC(now.getUTCFullYear(), 0, 1, 0, 0, 0, 0);
    endMs = todayEndMs;
    label = `Year to Date (${now.getUTCFullYear()})`;
  } else if (params.preset === 'custom') {
    const parsedStart = params.startDate ? parseUtcDateStart(params.startDate) : null;
    const parsedEnd = params.endDate ? parseUtcDateStart(params.endDate) : null;
    if (parsedStart === null || parsedEnd === null) {
      return { error: 'Enter valid start and end dates in YYYY-MM-DD format.' };
    }
    if (parsedStart > parsedEnd) {
      return { error: 'Start date must be on or before end date.' };
    }
    const days = Math.round((parsedEnd - parsedStart) / DAY_MS) + 1;
    if (days > MAX_CUSTOM_RANGE_DAYS) {
      return { error: 'Custom date range cannot exceed 5 years.' };
    }
    startMs = parsedStart;
    endMs = parsedEnd + DAY_MS - 1;
    label = `${params.startDate} to ${params.endDate}`;
  } else {
    return { error: 'Unsupported date filter preset.' };
  }

  const durationMs = endMs - startMs + 1;
  const dayCount = Math.max(1, Math.round(durationMs / DAY_MS));
  const prevEndMs = startMs - 1;
  const prevStartMs = prevEndMs - durationMs + 1;

  return {
    range: {
      preset: params.preset,
      startDate: toIsoDateUtc(startMs),
      endDate: toIsoDateUtc(endMs),
      startMs,
      endMs,
      prevStartDate: toIsoDateUtc(prevStartMs),
      prevEndDate: toIsoDateUtc(prevEndMs),
      prevStartMs,
      prevEndMs,
      dayCount,
      label,
    },
  };
}

function formatBucketLabel(bucketKey: string, mode: 'day' | 'month'): string {
  if (mode === 'month') {
    const [y, m] = bucketKey.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en-US', {
      month: 'short',
      year: '2-digit',
      timeZone: 'UTC',
    });
  }
  const [y, m, d] = bucketKey.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function getBucketKey(ms: number, mode: 'day' | 'month'): string {
  const iso = new Date(ms).toISOString();
  return mode === 'month' ? iso.slice(0, 7) : iso.slice(0, 10);
}

function inferBrandFromTitle(title: string): string {
  const trimmed = title.trim();
  if (!trimmed) return 'Unknown';
  const known = [
    'Apple',
    'Samsung',
    'OnePlus',
    'Google',
    'Xiaomi',
    'Redmi',
    'POCO',
    'Vivo',
    'iQOO',
    'Oppo',
    'Realme',
    'Motorola',
    'Nothing',
    'Nokia',
    'Asus',
    'Sony',
    'Honor',
    'Huawei',
  ];
  const lower = trimmed.toLowerCase();
  if (lower.includes('iphone')) return 'Apple';
  if (lower.includes('galaxy')) return 'Samsung';
  if (lower.includes('pixel')) return 'Google';
  const hit = known.find((b) => lower.startsWith(b.toLowerCase()) || lower.includes(` ${b.toLowerCase()} `));
  if (hit) return hit;
  return trimmed.split(/\s+/)[0] || 'Unknown';
}

function buildWindowBuckets(range: BiDateRange): {
  mode: 'day' | 'month';
  keys: string[];
  prevKeys: string[];
} {
  const mode: 'day' | 'month' = range.dayCount > 62 ? 'month' : 'day';
  const keys: string[] = [];
  const prevKeys: string[] = [];
  const seen = new Set<string>();
  const prevSeen = new Set<string>();

  if (mode === 'day') {
    for (let i = 0; i < range.dayCount; i += 1) {
      keys.push(toIsoDateUtc(range.startMs + i * DAY_MS));
      prevKeys.push(toIsoDateUtc(range.prevStartMs + i * DAY_MS));
    }
    return { mode, keys, prevKeys };
  }

  for (let ms = range.startMs; ms <= range.endMs; ms += DAY_MS) {
    const k = getBucketKey(ms, 'month');
    if (!seen.has(k)) {
      seen.add(k);
      keys.push(k);
    }
  }
  for (let ms = range.prevStartMs; ms <= range.prevEndMs; ms += DAY_MS) {
    const k = getBucketKey(ms, 'month');
    if (!prevSeen.has(k)) {
      prevSeen.add(k);
      prevKeys.push(k);
    }
  }
  return { mode, keys, prevKeys };
}

function normalizeFinancialConfig(input?: Partial<BiFinancialConfig>): BiFinancialConfig {
  const rate =
    typeof input?.commissionRatePct === 'number' &&
    Number.isFinite(input.commissionRatePct) &&
    input.commissionRatePct >= 0 &&
    input.commissionRatePct <= 100
      ? Math.round(input.commissionRatePct * 100) / 100
      : null;

  const costPerOrder =
    typeof input?.costPerOrderMinor === 'number' &&
    Number.isFinite(input.costPerOrderMinor) &&
    input.costPerOrderMinor >= 0
      ? Math.round(input.costPerOrderMinor)
      : null;

  const fixedCost =
    typeof input?.fixedCostMinor === 'number' &&
    Number.isFinite(input.fixedCostMinor) &&
    input.fixedCostMinor >= 0
      ? Math.round(input.fixedCostMinor)
      : null;

  return {
    commissionRatePct: rate,
    costPerOrderMinor: costPerOrder,
    fixedCostMinor: fixedCost,
  };
}

function computeRefundsForWindow(
  orders: readonly BiOrderRecord[],
  payments: readonly BiPaymentRecord[],
  returns: readonly BiReturnRecord[],
  startMs: number,
  endMs: number,
  currency: CurrencyCode
): { amountMinor: number; count: number; byOrderId: Map<string, number> } {
  const refundedOrderIds = new Set<string>();
  const byOrderId = new Map<string, number>();
  let amountMinor = 0;
  let count = 0;

  // 1. Explicit refunded payment records in window
  for (const pay of payments) {
    if (pay.status !== 'refunded') continue;
    const ms = safeMs(pay.createdAt);
    if (ms < startMs || ms > endMs) continue;
    count += 1;
    if (pay.orderId) {
      refundedOrderIds.add(pay.orderId);
      byOrderId.set(pay.orderId, (byOrderId.get(pay.orderId) ?? 0) + pay.amountMinor);
    }
    if (pay.currency === currency) {
      amountMinor += pay.amountMinor;
    }
  }

  // 2. Returns marked refunded without a matching refunded payment record
  const orderById = new Map(orders.map((o) => [o.id, o]));
  for (const ret of returns) {
    if (ret.status !== 'refunded') continue;
    if (refundedOrderIds.has(ret.orderId)) continue;
    const ms = safeMs(ret.createdAt);
    if (ms < startMs || ms > endMs) continue;
    refundedOrderIds.add(ret.orderId);
    count += 1;
    const order = orderById.get(ret.orderId);
    if (order && order.currency === currency) {
      amountMinor += order.totalMinor;
      byOrderId.set(order.id, order.totalMinor);
    }
  }

  // 3. Orders marked returned without payment/return record in window
  for (const order of orders) {
    if (order.status !== 'returned') continue;
    if (refundedOrderIds.has(order.id)) continue;
    const ms = safeMs(order.createdAt);
    if (ms < startMs || ms > endMs) continue;
    refundedOrderIds.add(order.id);
    count += 1;
    if (order.currency === currency) {
      amountMinor += order.totalMinor;
      byOrderId.set(order.id, order.totalMinor);
    }
  }

  return { amountMinor, count, byOrderId };
}

export function computeBiReport(params: {
  dataset: BiDataset;
  range: BiDateRange;
  financialConfig?: Partial<BiFinancialConfig>;
  primaryCurrency?: CurrencyCode;
}): BiReportMetrics {
  const currency: CurrencyCode = params.primaryCurrency ?? 'INR';
  const cfg = normalizeFinancialConfig(params.financialConfig);
  const { range } = params;

  // Strictly exclude demo listings from real BI calculations
  const realListings = params.dataset.listings.filter((l) => !l.isDemo);
  const listingById = new Map(realListings.map((l) => [l.id, l]));

  const gmvByCurrency: Record<string, number> = {};
  let hasOtherCurrencies = false;

  const isInCurrent = (iso: string) => {
    const ms = safeMs(iso);
    return ms >= range.startMs && ms <= range.endMs;
  };
  const isInPrev = (iso: string) => {
    const ms = safeMs(iso);
    return ms >= range.prevStartMs && ms <= range.prevEndMs;
  };

  // --- Orders & GMV ---
  let curOrders = 0;
  let prevOrders = 0;
  let curConfirmed = 0;
  let prevConfirmed = 0;
  let curPending = 0;
  let prevPending = 0;
  let curCancelled = 0;
  let prevCancelled = 0;
  let curGmv = 0;
  let prevGmv = 0;

  const statusCounts = new Map<string, number>();
  const brandMap = new Map<string, BiBrandStat>();
  const productMap = new Map<string, BiProductStat>();
  const sellerMap = new Map<
    string,
    { sellerId: string; sellerName: string; unitsSold: number; orderIds: Set<string>; gmvMinor: number; activeListings: number }
  >();

  // Seed brand & seller maps with real active listing inventory counts
  for (const listing of realListings) {
    const isActive = listing.status === 'available';
    const bKey = listing.brand.trim() || 'Unknown';
    const existingBrand = brandMap.get(bKey) ?? {
      brand: bKey,
      unitsSold: 0,
      gmvMinor: 0,
      orderCount: 0,
      activeListings: 0,
      avgPriceMinor: 0,
    };
    if (isActive) existingBrand.activeListings += 1;
    brandMap.set(bKey, existingBrand);

    if (isActive) {
      const sKey = listing.sellerId || 'unknown';
      const existingSeller = sellerMap.get(sKey) ?? {
        sellerId: sKey,
        sellerName: listing.sellerName || 'Marketplace Seller',
        unitsSold: 0,
        orderIds: new Set<string>(),
        gmvMinor: 0,
        activeListings: 0,
      };
      existingSeller.activeListings += 1;
      sellerMap.set(sKey, existingSeller);
    }
  }

  for (const order of params.dataset.orders) {
    const inCur = isInCurrent(order.createdAt);
    const inPrev = isInPrev(order.createdAt);

    if (inCur) {
      curOrders += 1;
      statusCounts.set(order.status, (statusCounts.get(order.status) ?? 0) + 1);
      if (order.status === 'pending_payment') curPending += 1;
      if (order.status === 'cancelled') curCancelled += 1;

      if (CONFIRMED_ORDER_STATUSES.has(order.status)) {
        curConfirmed += 1;
        gmvByCurrency[order.currency] = (gmvByCurrency[order.currency] ?? 0) + order.totalMinor;
        if (order.currency === currency) {
          curGmv += order.totalMinor;
        } else {
          hasOtherCurrencies = true;
        }

        const seenBrandsInOrder = new Set<string>();
        for (const item of order.items) {
          const listing = listingById.get(item.phoneId);
          const brand = item.brand || listing?.brand || inferBrandFromTitle(item.titleSnapshot);
          const sellerId = item.sellerId || listing?.sellerId || 'unknown';
          const sellerName = item.sellerName || listing?.sellerName || 'Mobix Marketplace';
          const qty = Math.max(0, item.quantity || 1);
          const lineMinor = order.currency === currency ? item.unitPriceMinor * qty : 0;

          // Brand
          const bStat = brandMap.get(brand) ?? {
            brand,
            unitsSold: 0,
            gmvMinor: 0,
            orderCount: 0,
            activeListings: 0,
            avgPriceMinor: 0,
          };
          bStat.unitsSold += qty;
          bStat.gmvMinor += lineMinor;
          if (!seenBrandsInOrder.has(brand)) {
            bStat.orderCount += 1;
            seenBrandsInOrder.add(brand);
          }
          brandMap.set(brand, bStat);

          // Product
          const pStat = productMap.get(item.phoneId) ?? {
            phoneId: item.phoneId,
            title: item.titleSnapshot || listing?.title || 'Smartphone',
            brand,
            sellerName,
            unitsSold: 0,
            gmvMinor: 0,
            avgUnitPriceMinor: 0,
          };
          pStat.unitsSold += qty;
          pStat.gmvMinor += lineMinor;
          productMap.set(item.phoneId, pStat);

          // Seller
          const sStat = sellerMap.get(sellerId) ?? {
            sellerId,
            sellerName,
            unitsSold: 0,
            orderIds: new Set<string>(),
            gmvMinor: 0,
            activeListings: 0,
          };
          sStat.unitsSold += qty;
          sStat.gmvMinor += lineMinor;
          sStat.orderIds.add(order.id);
          sellerMap.set(sellerId, sStat);
        }
      }
    } else if (inPrev) {
      prevOrders += 1;
      if (order.status === 'pending_payment') prevPending += 1;
      if (order.status === 'cancelled') prevCancelled += 1;
      if (CONFIRMED_ORDER_STATUSES.has(order.status)) {
        prevConfirmed += 1;
        if (order.currency === currency) {
          prevGmv += order.totalMinor;
        }
      }
    }
  }

  // --- Refunds ---
  const curRefunds = computeRefundsForWindow(
    params.dataset.orders,
    params.dataset.payments,
    params.dataset.returns,
    range.startMs,
    range.endMs,
    currency
  );
  const prevRefunds = computeRefundsForWindow(
    params.dataset.orders,
    params.dataset.payments,
    params.dataset.returns,
    range.prevStartMs,
    range.prevEndMs,
    currency
  );

  // --- Commission / Revenue / Profit ---
  const revenueConfigured = cfg.commissionRatePct !== null;
  const rateFactor = revenueConfigured ? cfg.commissionRatePct! / 100 : 0;

  const grossCommissionMinor = revenueConfigured ? Math.round(curGmv * rateFactor) : 0;
  const refundedCommissionMinor = revenueConfigured
    ? Math.round(curRefunds.amountMinor * rateFactor)
    : 0;
  const netPlatformRevenueMinor = Math.max(0, grossCommissionMinor - refundedCommissionMinor);

  const prevGrossCommission = revenueConfigured ? Math.round(prevGmv * rateFactor) : 0;
  const prevRefundedCommission = revenueConfigured
    ? Math.round(prevRefunds.amountMinor * rateFactor)
    : 0;
  const prevNetPlatformRevenueMinor = Math.max(0, prevGrossCommission - prevRefundedCommission);

  const operatingCostMinor =
    (cfg.fixedCostMinor ?? 0) + (cfg.costPerOrderMinor ?? 0) * curConfirmed;
  const prevOperatingCostMinor =
    (cfg.fixedCostMinor ?? 0) + (cfg.costPerOrderMinor ?? 0) * prevConfirmed;

  const estimatedProfitMinor = revenueConfigured
    ? netPlatformRevenueMinor - operatingCostMinor
    : null;
  const prevEstimatedProfitMinor = revenueConfigured
    ? prevNetPlatformRevenueMinor - prevOperatingCostMinor
    : null;

  const avgOrderValueMinor = curConfirmed > 0 ? Math.round(curGmv / curConfirmed) : 0;
  const prevAvgOrderValueMinor = prevConfirmed > 0 ? Math.round(prevGmv / prevConfirmed) : 0;

  // --- Customers & Sellers ---
  const customers = params.dataset.users.filter((u) => !STAFF_ROLES.has(u.role));
  let curNewCustomers = 0;
  let prevNewCustomers = 0;
  let baseCustomersBeforeRange = 0;
  let totalCustomersThroughEnd = 0;

  for (const c of customers) {
    const ms = safeMs(c.createdAt);
    if (ms <= range.endMs) totalCustomersThroughEnd += 1;
    if (ms < range.startMs) baseCustomersBeforeRange += 1;
    if (ms >= range.startMs && ms <= range.endMs) curNewCustomers += 1;
    else if (ms >= range.prevStartMs && ms <= range.prevEndMs) prevNewCustomers += 1;
  }

  let curNewSellers = 0;
  let prevNewSellers = 0;
  let baseSellersBeforeRange = 0;
  let totalSellersThroughEnd = 0;
  let approvedSellers = 0;
  let pendingSellers = 0;

  for (const s of params.dataset.sellers) {
    const ms = safeMs(s.createdAt);
    if (s.approvalStatus === 'approved' || s.approvalStatus === 'verified') approvedSellers += 1;
    if (s.approvalStatus === 'pending') pendingSellers += 1;
    if (ms <= range.endMs) totalSellersThroughEnd += 1;
    if (ms < range.startMs) baseSellersBeforeRange += 1;
    if (ms >= range.startMs && ms <= range.endMs) curNewSellers += 1;
    else if (ms >= range.prevStartMs && ms <= range.prevEndMs) prevNewSellers += 1;
  }

  // --- Listings ---
  let curListingsCreated = 0;
  let prevListingsCreated = 0;
  let activeListings = 0;
  for (const l of realListings) {
    if (l.status === 'available') activeListings += 1;
    if (isInCurrent(l.createdAt)) curListingsCreated += 1;
    else if (isInPrev(l.createdAt)) prevListingsCreated += 1;
  }

  // --- Time series ---
  const { mode, keys, prevKeys } = buildWindowBuckets(range);
  const bucketMap = new Map<string, BiTimePoint>();
  for (const key of keys) {
    bucketMap.set(key, {
      bucketKey: key,
      label: formatBucketLabel(key, mode),
      gmvMinor: 0,
      prevGmvMinor: 0,
      platformRevenueMinor: 0,
      refundsMinor: 0,
      ordersCount: 0,
      confirmedOrdersCount: 0,
      newCustomers: 0,
      cumulativeCustomers: 0,
      newSellers: 0,
      cumulativeSellers: 0,
    });
  }
  const prevGmvByKey = new Map<string, number>();

  for (const order of params.dataset.orders) {
    const ms = safeMs(order.createdAt);
    if (ms >= range.startMs && ms <= range.endMs) {
      const k = getBucketKey(ms, mode);
      const pt = bucketMap.get(k);
      if (pt) {
        pt.ordersCount += 1;
        if (CONFIRMED_ORDER_STATUSES.has(order.status)) {
          pt.confirmedOrdersCount += 1;
          if (order.currency === currency) {
            pt.gmvMinor += order.totalMinor;
            if (revenueConfigured) {
              pt.platformRevenueMinor += Math.round(order.totalMinor * rateFactor);
            }
          }
        }
      }
    } else if (
      ms >= range.prevStartMs &&
      ms <= range.prevEndMs &&
      CONFIRMED_ORDER_STATUSES.has(order.status) &&
      order.currency === currency
    ) {
      const pk = getBucketKey(ms, mode);
      prevGmvByKey.set(pk, (prevGmvByKey.get(pk) ?? 0) + order.totalMinor);
    }
  }

  for (const pay of params.dataset.payments) {
    if (pay.status !== 'refunded' || pay.currency !== currency) continue;
    const ms = safeMs(pay.createdAt);
    if (ms >= range.startMs && ms <= range.endMs) {
      const pt = bucketMap.get(getBucketKey(ms, mode));
      if (pt) {
        pt.refundsMinor += pay.amountMinor;
        if (revenueConfigured) {
          pt.platformRevenueMinor = Math.max(
            0,
            pt.platformRevenueMinor - Math.round(pay.amountMinor * rateFactor)
          );
        }
      }
    }
  }

  for (const c of customers) {
    const ms = safeMs(c.createdAt);
    if (ms >= range.startMs && ms <= range.endMs) {
      const pt = bucketMap.get(getBucketKey(ms, mode));
      if (pt) pt.newCustomers += 1;
    }
  }
  for (const s of params.dataset.sellers) {
    const ms = safeMs(s.createdAt);
    if (ms >= range.startMs && ms <= range.endMs) {
      const pt = bucketMap.get(getBucketKey(ms, mode));
      if (pt) pt.newSellers += 1;
    }
  }

  let runningCustomers = baseCustomersBeforeRange;
  let runningSellers = baseSellersBeforeRange;
  const series: BiTimePoint[] = keys.map((key, idx) => {
    const pt = bucketMap.get(key)!;
    runningCustomers += pt.newCustomers;
    runningSellers += pt.newSellers;
    const prevKey = prevKeys[idx];
    return {
      ...pt,
      prevGmvMinor: prevKey ? prevGmvByKey.get(prevKey) ?? 0 : 0,
      cumulativeCustomers: runningCustomers,
      cumulativeSellers: runningSellers,
    };
  });

  // --- Finalize rankings ---
  const brands: BiBrandStat[] = Array.from(brandMap.values())
    .map((b) => ({
      ...b,
      avgPriceMinor: b.unitsSold > 0 ? Math.round(b.gmvMinor / b.unitsSold) : 0,
    }))
    .sort((a, b) => b.gmvMinor - a.gmvMinor || b.unitsSold - a.unitsSold || b.activeListings - a.activeListings);

  const topProducts: BiProductStat[] = Array.from(productMap.values())
    .map((p) => ({
      ...p,
      avgUnitPriceMinor: p.unitsSold > 0 ? Math.round(p.gmvMinor / p.unitsSold) : 0,
    }))
    .sort((a, b) => b.gmvMinor - a.gmvMinor || b.unitsSold - a.unitsSold)
    .slice(0, 10);

  const topSellers: BiSellerStat[] = Array.from(sellerMap.values())
    .map((s) => ({
      sellerId: s.sellerId,
      sellerName: s.sellerName,
      unitsSold: s.unitsSold,
      orderCount: s.orderIds.size,
      gmvMinor: s.gmvMinor,
      activeListings: s.activeListings,
    }))
    .sort((a, b) => b.gmvMinor - a.gmvMinor || b.unitsSold - a.unitsSold || b.activeListings - a.activeListings)
    .slice(0, 10);

  const orderStatusBreakdown: BiStatusCount[] = Array.from(statusCounts.entries())
    .map(([status, count]) => ({
      status,
      label: STATUS_LABELS[status] ?? status.replace(/_/g, ' '),
      count,
    }))
    .sort((a, b) => b.count - a.count);

  const isEmpty = curOrders === 0 && curGmv === 0 && curRefunds.count === 0;

  return {
    range,
    financialConfig: cfg,
    currency,
    hasOtherCurrencies,
    gmvByCurrency,
    isEmpty,
    financials: {
      gmvMinor: curGmv,
      prevGmvMinor: prevGmv,
      gmvDeltaPct: calcDeltaPct(curGmv, prevGmv),
      grossCommissionMinor,
      refundedCommissionMinor,
      netPlatformRevenueMinor,
      prevNetPlatformRevenueMinor,
      netRevenueDeltaPct: revenueConfigured
        ? calcDeltaPct(netPlatformRevenueMinor, prevNetPlatformRevenueMinor)
        : null,
      revenueStatus: revenueConfigured ? 'configured' : 'TBD',
      refundsMinor: curRefunds.amountMinor,
      prevRefundsMinor: prevRefunds.amountMinor,
      refundsDeltaPct: calcDeltaPct(curRefunds.amountMinor, prevRefunds.amountMinor),
      operatingCostMinor,
      estimatedProfitMinor,
      prevEstimatedProfitMinor,
      profitDeltaPct:
        estimatedProfitMinor !== null && prevEstimatedProfitMinor !== null
          ? calcDeltaPct(estimatedProfitMinor, prevEstimatedProfitMinor)
          : null,
      profitStatus: revenueConfigured ? 'configured' : 'TBD',
      avgOrderValueMinor,
      prevAvgOrderValueMinor,
      aovDeltaPct: calcDeltaPct(avgOrderValueMinor, prevAvgOrderValueMinor),
    },
    kpis: {
      orders: makeMetric(curOrders, prevOrders),
      confirmedOrders: makeMetric(curConfirmed, prevConfirmed),
      pendingOrders: makeMetric(curPending, prevPending),
      cancelledOrders: makeMetric(curCancelled, prevCancelled),
      refundCount: makeMetric(curRefunds.count, prevRefunds.count),
      customers: makeMetric(curNewCustomers, prevNewCustomers),
      totalCustomers: totalCustomersThroughEnd,
      sellers: makeMetric(curNewSellers, prevNewSellers),
      totalSellers: totalSellersThroughEnd,
      approvedSellers,
      pendingSellers,
      listingsCreated: makeMetric(curListingsCreated, prevListingsCreated),
      activeListings,
      totalRealListings: realListings.length,
    },
    series,
    orderStatusBreakdown,
    brands,
    topProducts,
    topSellers,
    generatedAt: new Date().toISOString(),
  };
}

function minorToMajor(minor: number): number {
  return Math.round((minor / 100) * 100) / 100;
}

/**
 * Strips all PII (names, emails, IDs, addresses, phones) before sending metrics to AI.
 */
export function buildAnonymizedBiSnapshot(report: BiReportMetrics): AnonymizedBiSnapshot {
  return {
    periodLabel: report.range.label,
    preset: report.range.preset,
    startDate: report.range.startDate,
    endDate: report.range.endDate,
    dayCount: report.range.dayCount,
    currency: report.currency,
    isEmpty: report.isEmpty,
    financials: {
      gmvInr: minorToMajor(report.financials.gmvMinor),
      prevGmvInr: minorToMajor(report.financials.prevGmvMinor),
      gmvDeltaPct: report.financials.gmvDeltaPct,
      netPlatformRevenueInr:
        report.financials.revenueStatus === 'configured'
          ? minorToMajor(report.financials.netPlatformRevenueMinor)
          : null,
      revenueStatus: report.financials.revenueStatus,
      commissionRatePct: report.financialConfig.commissionRatePct,
      refundsInr: minorToMajor(report.financials.refundsMinor),
      prevRefundsInr: minorToMajor(report.financials.prevRefundsMinor),
      estimatedProfitInr:
        report.financials.estimatedProfitMinor !== null
          ? minorToMajor(report.financials.estimatedProfitMinor)
          : null,
      profitStatus: report.financials.profitStatus,
      avgOrderValueInr: minorToMajor(report.financials.avgOrderValueMinor),
    },
    counts: {
      orders: report.kpis.orders.current,
      prevOrders: report.kpis.orders.previous,
      confirmedOrders: report.kpis.confirmedOrders.current,
      pendingOrders: report.kpis.pendingOrders.current,
      cancelledOrders: report.kpis.cancelledOrders.current,
      refunds: report.kpis.refundCount.current,
      newCustomers: report.kpis.customers.current,
      prevNewCustomers: report.kpis.customers.previous,
      totalCustomers: report.kpis.totalCustomers,
      newSellers: report.kpis.sellers.current,
      prevNewSellers: report.kpis.sellers.previous,
      totalSellers: report.kpis.totalSellers,
      approvedSellers: report.kpis.approvedSellers,
      pendingSellers: report.kpis.pendingSellers,
      activeListings: report.kpis.activeListings,
      totalRealListings: report.kpis.totalRealListings,
    },
    topBrands: report.brands.slice(0, 8).map((b) => ({
      brand: b.brand,
      unitsSold: b.unitsSold,
      gmvInr: minorToMajor(b.gmvMinor),
      activeListings: b.activeListings,
    })),
    topProducts: report.topProducts.slice(0, 6).map((p) => ({
      title: p.title.slice(0, 80),
      brand: p.brand,
      unitsSold: p.unitsSold,
      gmvInr: minorToMajor(p.gmvMinor),
    })),
    topSellerTiers: report.topSellers
      .filter((s) => s.unitsSold > 0 || s.gmvMinor > 0)
      .slice(0, 5)
      .map((s, idx) => ({
        rank: idx + 1,
        orderCount: s.orderCount,
        unitsSold: s.unitsSold,
        gmvInr: minorToMajor(s.gmvMinor),
      })),
    orderStatusBreakdown: report.orderStatusBreakdown.map((s) => ({
      status: s.status,
      count: s.count,
    })),
  };
}

/**
 * Escapes CSV fields per RFC 4180 and neutralizes spreadsheet formula injection
 * (`=`, `+`, `-`, `@`, `\t`, `\r`).
 */
export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildBiReportCsv(
  report: BiReportMetrics,
  options?: { isDemoPreview?: boolean }
): string {
  const isDemo = Boolean(options?.isDemoPreview);
  const rows: unknown[][] = [
    [isDemo ? 'MOBIX AI Business Intelligence Report [DEMO SAMPLE PREVIEW]' : 'MOBIX AI Business Intelligence Report'],
    ['Data Source', isDemo ? 'Isolated Demo Preview Dataset (sample data — NOT real transactions)' : 'Live Marketplace Database'],
    ['Period', report.range.label],
    ['Date Range (UTC)', `${report.range.startDate} to ${report.range.endDate}`],
    ['Comparison Range (UTC)', `${report.range.prevStartDate} to ${report.range.prevEndDate}`],
    ['Currency', report.currency],
    ['Generated At', report.generatedAt],
    ['Demo Listings Excluded', 'Yes (real phones & orders only)'],
    [],
    ['KPI Summary', 'Current Period', 'Previous Period', 'Delta %', 'Status / Note'],
    ['GMV (Gross Merchandise Value)', minorToMajor(report.financials.gmvMinor), minorToMajor(report.financials.prevGmvMinor), report.financials.gmvDeltaPct ?? 'N/A', 'Confirmed/paid/fulfilled orders'],
    [
      'Net Platform Revenue (Commissions)',
      report.financials.revenueStatus === 'configured' ? minorToMajor(report.financials.netPlatformRevenueMinor) : 'TBD',
      report.financials.revenueStatus === 'configured' ? minorToMajor(report.financials.prevNetPlatformRevenueMinor) : 'TBD',
      report.financials.netRevenueDeltaPct ?? 'N/A',
      report.financialConfig.commissionRatePct !== null ? `${report.financialConfig.commissionRatePct}% commission rate` : 'Commission rate TBD',
    ],
    ['Refunds (Gross)', minorToMajor(report.financials.refundsMinor), minorToMajor(report.financials.prevRefundsMinor), report.financials.refundsDeltaPct ?? 'N/A', `${report.kpis.refundCount.current} refund event(s)`],
    [
      'Estimated Operating Profit',
      report.financials.estimatedProfitMinor !== null ? minorToMajor(report.financials.estimatedProfitMinor) : 'TBD',
      report.financials.prevEstimatedProfitMinor !== null ? minorToMajor(report.financials.prevEstimatedProfitMinor) : 'TBD',
      report.financials.profitDeltaPct ?? 'N/A',
      report.financials.profitStatus === 'configured' ? 'Net platform revenue minus entered operating costs' : 'Requires commission rate',
    ],
    ['Average Order Value (AOV)', minorToMajor(report.financials.avgOrderValueMinor), minorToMajor(report.financials.prevAvgOrderValueMinor), report.financials.aovDeltaPct ?? 'N/A', 'GMV / confirmed orders'],
    ['Total Orders', report.kpis.orders.current, report.kpis.orders.previous, report.kpis.orders.deltaPct ?? 'N/A', ''],
    ['Confirmed Orders', report.kpis.confirmedOrders.current, report.kpis.confirmedOrders.previous, report.kpis.confirmedOrders.deltaPct ?? 'N/A', ''],
    ['Pending Payment Orders', report.kpis.pendingOrders.current, report.kpis.pendingOrders.previous, report.kpis.pendingOrders.deltaPct ?? 'N/A', ''],
    ['Cancelled Orders', report.kpis.cancelledOrders.current, report.kpis.cancelledOrders.previous, report.kpis.cancelledOrders.deltaPct ?? 'N/A', ''],
    ['New Customers', report.kpis.customers.current, report.kpis.customers.previous, report.kpis.customers.deltaPct ?? 'N/A', `Total cumulative: ${report.kpis.totalCustomers}`],
    ['New Sellers', report.kpis.sellers.current, report.kpis.sellers.previous, report.kpis.sellers.deltaPct ?? 'N/A', `Approved: ${report.kpis.approvedSellers}, Pending: ${report.kpis.pendingSellers}`],
    ['Active Real Listings', report.kpis.activeListings, 'N/A', 'N/A', `Total real listings: ${report.kpis.totalRealListings}`],
    [],
    ['Time Series', 'GMV', 'Prev Period GMV', 'Platform Revenue', 'Refunds', 'Orders', 'Confirmed Orders', 'New Customers', 'Cumulative Customers', 'New Sellers', 'Cumulative Sellers'],
    ...report.series.map((pt) => [
      pt.bucketKey,
      minorToMajor(pt.gmvMinor),
      minorToMajor(pt.prevGmvMinor),
      minorToMajor(pt.platformRevenueMinor),
      minorToMajor(pt.refundsMinor),
      pt.ordersCount,
      pt.confirmedOrdersCount,
      pt.newCustomers,
      pt.cumulativeCustomers,
      pt.newSellers,
      pt.cumulativeSellers,
    ]),
    [],
    ['Top Smartphone Brands', 'Units Sold', 'GMV', 'Orders', 'Active Listings', 'Avg Price'],
    ...report.brands.map((b) => [b.brand, b.unitsSold, minorToMajor(b.gmvMinor), b.orderCount, b.activeListings, minorToMajor(b.avgPriceMinor)]),
    [],
    ['Top Selling Products', 'Brand', 'Seller', 'Units Sold', 'GMV', 'Avg Unit Price'],
    ...report.topProducts.map((p) => [p.title, p.brand, p.sellerName, p.unitsSold, minorToMajor(p.gmvMinor), minorToMajor(p.avgUnitPriceMinor)]),
    [],
    ['Top Sellers', 'Orders', 'Units Sold', 'GMV', 'Active Listings'],
    ...report.topSellers.map((s) => [s.sellerName, s.orderCount, s.unitsSold, minorToMajor(s.gmvMinor), s.activeListings]),
  ];

  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
}
