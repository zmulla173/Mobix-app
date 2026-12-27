import {
  computeBiReport,
  resolveBiDateRange,
  type BiDataset,
  type BiFinancialConfig,
  type BiReportMetrics,
} from './biAnalytics.ts';

export type CopilotDataSource = 'firestore' | 'server_api' | 'demo_preview';

export interface CopilotChartSeries {
  key: string;
  label: string;
  color: string;
  kind?: 'bar' | 'line' | 'area';
}

export interface CopilotChartSpec {
  type: 'bar' | 'line' | 'area' | 'composed';
  title: string;
  subtitle: string;
  xKey: string;
  valueUnit: 'inr' | 'count' | 'pct';
  series: CopilotChartSeries[];
  data: Array<Record<string, string | number>>;
}

export interface CopilotRecommendation {
  priority: 'high' | 'medium' | 'low';
  action: string;
  rationale: string;
}

export interface CopilotHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface CopilotUnderperformingProduct {
  title: string;
  brand: string;
  sellerName: string;
  priceInr: number;
  stockQty: number;
  unitsSold: number;
  daysListed: number;
}

export interface CopilotPeriodSnapshot {
  label: string;
  startDate: string;
  endDate: string;
  prevStartDate: string;
  prevEndDate: string;
  dayCount: number;
  isEmpty: boolean;
  financials: {
    gmvInr: number;
    prevGmvInr: number;
    gmvDeltaPct: number | null;
    netPlatformRevenueInr: number | null;
    prevNetPlatformRevenueInr: number | null;
    netRevenueDeltaPct: number | null;
    revenueStatus: 'configured' | 'TBD';
    commissionRatePct: number | null;
    refundsInr: number;
    prevRefundsInr: number;
    refundsDeltaPct: number | null;
    estimatedProfitInr: number | null;
    prevEstimatedProfitInr: number | null;
    profitStatus: 'configured' | 'TBD';
    avgOrderValueInr: number;
    prevAvgOrderValueInr: number;
    aovDeltaPct: number | null;
  };
  counts: {
    orders: number;
    prevOrders: number;
    ordersDeltaPct: number | null;
    confirmedOrders: number;
    prevConfirmedOrders: number;
    confirmedOrdersDeltaPct: number | null;
    pendingOrders: number;
    prevPendingOrders: number;
    cancelledOrders: number;
    prevCancelledOrders: number;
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
  brands: Array<{
    brand: string;
    unitsSold: number;
    gmvInr: number;
    orderCount: number;
    activeListings: number;
    avgPriceInr: number;
  }>;
  topProducts: Array<{
    title: string;
    brand: string;
    sellerName: string;
    unitsSold: number;
    gmvInr: number;
    avgUnitPriceInr: number;
  }>;
  topSellers: Array<{
    sellerName: string;
    orderCount: number;
    unitsSold: number;
    gmvInr: number;
    activeListings: number;
  }>;
  orderStatusBreakdown: Array<{ status: string; label: string; count: number }>;
  series: Array<{
    label: string;
    gmvInr: number;
    prevGmvInr: number;
    revenueInr: number;
    refundsInr: number;
    orders: number;
    confirmedOrders: number;
    cumulativeCustomers: number;
    cumulativeSellers: number;
  }>;
}

/**
 * Compact, PII-free analytics context passed from the verified Admin client
 * (Cloud Firestore or isolated Demo Preview) to the AI Admin Copilot backend.
 * Zero buyer emails, phone numbers, addresses, or UIDs are included.
 */
export interface CopilotContextPayload {
  sourceLabel: string;
  isDemoPreview: boolean;
  generatedAt: string;
  monthly: CopilotPeriodSnapshot;
  last30Days: CopilotPeriodSnapshot;
  last7Days: CopilotPeriodSnapshot;
  underperformingProducts: CopilotUnderperformingProduct[];
  pendingReturnsCount: number;
}

export interface CopilotAssistantResponse {
  answer: string;
  actualFacts: string[];
  predictions: string[];
  recommendations: CopilotRecommendation[];
  chart: CopilotChartSpec | null;
  followUps: string[];
  toolsUsed: string[];
  provider: 'gemini' | 'deterministic_fallback';
  model: string | null;
  cached: boolean;
  notice: string | null;
  isDemoPreview: boolean;
  generatedAt: string;
}

export interface CopilotMessageRecord {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  actualFacts: string[];
  predictions: string[];
  recommendations: CopilotRecommendation[];
  chart: CopilotChartSpec | null;
  followUps: string[];
  toolsUsed: string[];
  provider: 'gemini' | 'deterministic_fallback' | 'user';
  notice: string | null;
  createdAt: string;
}

export interface CopilotConversationSummary {
  id: string;
  ownerUid: string;
  title: string;
  dataSource: CopilotDataSource;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

export const COPILOT_SUGGESTED_QUESTIONS: ReadonlyArray<string> = [
  "What is this month's revenue?",
  'Which smartphone brand sells the most?',
  'Who are my top sellers?',
  'Why did sales decrease?',
  'Compare this month with last month.',
  'Which products are underperforming?',
  'How many orders are pending?',
];

function roundInr(minor: number): number {
  return Math.round((minor / 100) * 100) / 100;
}

function summarizeReport(report: BiReportMetrics): CopilotPeriodSnapshot {
  return {
    label: report.range.label,
    startDate: report.range.startDate,
    endDate: report.range.endDate,
    prevStartDate: report.range.prevStartDate,
    prevEndDate: report.range.prevEndDate,
    dayCount: report.range.dayCount,
    isEmpty: report.isEmpty,
    financials: {
      gmvInr: roundInr(report.financials.gmvMinor),
      prevGmvInr: roundInr(report.financials.prevGmvMinor),
      gmvDeltaPct: report.financials.gmvDeltaPct,
      netPlatformRevenueInr:
        report.financials.revenueStatus === 'configured'
          ? roundInr(report.financials.netPlatformRevenueMinor)
          : null,
      prevNetPlatformRevenueInr:
        report.financials.revenueStatus === 'configured'
          ? roundInr(report.financials.prevNetPlatformRevenueMinor)
          : null,
      netRevenueDeltaPct: report.financials.netRevenueDeltaPct,
      revenueStatus: report.financials.revenueStatus,
      commissionRatePct: report.financialConfig.commissionRatePct,
      refundsInr: roundInr(report.financials.refundsMinor),
      prevRefundsInr: roundInr(report.financials.prevRefundsMinor),
      refundsDeltaPct: report.financials.refundsDeltaPct,
      estimatedProfitInr:
        report.financials.profitStatus === 'configured' &&
        report.financials.estimatedProfitMinor !== null
          ? roundInr(report.financials.estimatedProfitMinor)
          : null,
      prevEstimatedProfitInr:
        report.financials.profitStatus === 'configured' &&
        report.financials.prevEstimatedProfitMinor !== null
          ? roundInr(report.financials.prevEstimatedProfitMinor)
          : null,
      profitStatus: report.financials.profitStatus,
      avgOrderValueInr: roundInr(report.financials.avgOrderValueMinor),
      prevAvgOrderValueInr: roundInr(report.financials.prevAvgOrderValueMinor),
      aovDeltaPct: report.financials.aovDeltaPct,
    },
    counts: {
      orders: report.kpis.orders.current,
      prevOrders: report.kpis.orders.previous,
      ordersDeltaPct: report.kpis.orders.deltaPct,
      confirmedOrders: report.kpis.confirmedOrders.current,
      prevConfirmedOrders: report.kpis.confirmedOrders.previous,
      confirmedOrdersDeltaPct: report.kpis.confirmedOrders.deltaPct,
      pendingOrders: report.kpis.pendingOrders.current,
      prevPendingOrders: report.kpis.pendingOrders.previous,
      cancelledOrders: report.kpis.cancelledOrders.current,
      prevCancelledOrders: report.kpis.cancelledOrders.previous,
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
    brands: report.brands.slice(0, 10).map((b) => ({
      brand: b.brand,
      unitsSold: b.unitsSold,
      gmvInr: roundInr(b.gmvMinor),
      orderCount: b.orderCount,
      activeListings: b.activeListings,
      avgPriceInr: roundInr(b.avgPriceMinor),
    })),
    topProducts: report.topProducts.slice(0, 10).map((p) => ({
      title: p.title.slice(0, 90),
      brand: p.brand.slice(0, 48),
      sellerName: p.sellerName.slice(0, 64),
      unitsSold: p.unitsSold,
      gmvInr: roundInr(p.gmvMinor),
      avgUnitPriceInr: roundInr(p.avgUnitPriceMinor),
    })),
    topSellers: report.topSellers.slice(0, 10).map((s) => ({
      sellerName: s.sellerName.slice(0, 64),
      orderCount: s.orderCount,
      unitsSold: s.unitsSold,
      gmvInr: roundInr(s.gmvMinor),
      activeListings: s.activeListings,
    })),
    orderStatusBreakdown: report.orderStatusBreakdown.slice(0, 12).map((st) => ({
      status: st.status,
      label: st.label,
      count: st.count,
    })),
    series: report.series.slice(-31).map((pt) => ({
      label: pt.label,
      gmvInr: roundInr(pt.gmvMinor),
      prevGmvInr: roundInr(pt.prevGmvMinor),
      revenueInr: roundInr(pt.platformRevenueMinor),
      refundsInr: roundInr(pt.refundsMinor),
      orders: pt.ordersCount,
      confirmedOrders: pt.confirmedOrdersCount,
      cumulativeCustomers: pt.cumulativeCustomers,
      cumulativeSellers: pt.cumulativeSellers,
    })),
  };
}

const CONFIRMED_STATUSES = new Set([
  'confirmed',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'return_requested',
  'returned',
]);

/**
 * Computes real available listings with lowest (or zero) unit sales over the last 30 days.
 * Strictly excludes demo/mock listings inside live datasets.
 */
export function computeUnderperformingListings(
  dataset: BiDataset,
  nowMs = Date.now(),
  limitCount = 8
): CopilotUnderperformingProduct[] {
  const windowStartMs = nowMs - 30 * 24 * 60 * 60 * 1000;
  const unitsByPhone = new Map<string, number>();

  for (const order of dataset.orders) {
    if (!CONFIRMED_STATUSES.has(order.status)) continue;
    const t = Date.parse(order.createdAt);
    if (!Number.isFinite(t) || t < windowStartMs || t > nowMs) continue;
    for (const item of order.items) {
      unitsByPhone.set(item.phoneId, (unitsByPhone.get(item.phoneId) ?? 0) + item.quantity);
    }
  }

  return dataset.listings
    .filter((l) => !l.isDemo && l.status === 'available')
    .map((l) => {
      const createdMs = Date.parse(l.createdAt);
      const daysListed = Number.isFinite(createdMs)
        ? Math.max(0, Math.floor((nowMs - createdMs) / (24 * 60 * 60 * 1000)))
        : 0;
      return {
        title: l.title.slice(0, 90),
        brand: l.brand.slice(0, 48),
        sellerName: l.sellerName.slice(0, 64),
        priceInr: roundInr(l.priceMinor),
        stockQty: l.stockQty,
        unitsSold: unitsByPhone.get(l.id) ?? 0,
        daysListed,
      };
    })
    .sort((a, b) => a.unitsSold - b.unitsSold || b.daysListed - a.daysListed || b.stockQty - a.stockQty)
    .slice(0, limitCount);
}

/**
 * Builds the compact, PII-free analytics context shared by both client (Firestore / Demo Preview)
 * and server (`server_api`) execution paths.
 */
export function buildCopilotContextFromDataset(params: {
  dataset: BiDataset;
  financialConfig?: BiFinancialConfig;
  sourceLabel: string;
  isDemoPreview?: boolean;
  nowMs?: number;
}): CopilotContextPayload {
  const nowMs = params.nowMs ?? Date.now();
  const monthlyRange = resolveBiDateRange({ preset: 'monthly', nowMs }).range!;
  const last30Range = resolveBiDateRange({ preset: '30d', nowMs }).range!;
  const last7Range = resolveBiDateRange({ preset: '7d', nowMs }).range!;

  const monthlyReport = computeBiReport({
    dataset: params.dataset,
    range: monthlyRange,
    financialConfig: params.financialConfig,
  });
  const last30Report = computeBiReport({
    dataset: params.dataset,
    range: last30Range,
    financialConfig: params.financialConfig,
  });
  const last7Report = computeBiReport({
    dataset: params.dataset,
    range: last7Range,
    financialConfig: params.financialConfig,
  });

  const pendingReturnsCount = params.dataset.returns.filter((r) =>
    r.status === 'requested' || r.status === 'under_review'
  ).length;

  return {
    sourceLabel: params.sourceLabel,
    isDemoPreview: Boolean(params.isDemoPreview),
    generatedAt: new Date(nowMs).toISOString(),
    monthly: summarizeReport(monthlyReport),
    last30Days: summarizeReport(last30Report),
    last7Days: summarizeReport(last7Report),
    underperformingProducts: computeUnderperformingListings(params.dataset, nowMs, 8),
    pendingReturnsCount,
  };
}
