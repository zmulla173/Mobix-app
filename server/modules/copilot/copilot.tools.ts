import type {
  CopilotChartSpec,
  CopilotContextPayload,
  CopilotPeriodSnapshot,
} from '../../../src/lib/copilotTypes.ts';

export type CopilotToolName =
  | 'get_financial_summary'
  | 'compare_periods'
  | 'get_top_brands'
  | 'get_top_sellers'
  | 'get_underperforming_products'
  | 'get_pending_orders_summary'
  | 'get_revenue_timeseries'
  | 'get_simple_projection';

export interface CopilotToolExecution {
  name: CopilotToolName;
  readOnly: true;
  period: string;
  summary: Record<string, unknown>;
}

export interface CopilotRoutingPlan {
  toolCalls: CopilotToolExecution[];
  suggestedChart: CopilotChartSpec | null;
  primaryPeriod: CopilotPeriodSnapshot;
  isPredictionQuery: boolean;
}

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function selectPeriod(question: string, ctx: CopilotContextPayload): CopilotPeriodSnapshot {
  const q = question.toLowerCase();
  if (/\b(week|7\s*d|7\s*day|last\s*7)\b/.test(q)) return ctx.last7Days;
  if (/\b(30\s*d|30\s*day|last\s*30)\b/.test(q)) return ctx.last30Days;
  return ctx.monthly;
}

/**
 * Strictly read-only analytics tool dispatcher.
 * Zero database mutations are possible here; every tool reads exclusively from
 * the computed BI snapshot generated from real database records (or explicit Demo Preview).
 */
export function executeCopilotTools(
  question: string,
  ctx: CopilotContextPayload
): CopilotRoutingPlan {
  const q = question.toLowerCase();
  const period = selectPeriod(q, ctx);
  const tools: CopilotToolExecution[] = [];

  const wantsRevenue = /\b(revenue|gmv|sales|income|profit|commission|earn|earnings|aov|average order|refunds?|margins?)\b/.test(q);
  const wantsCompare = /\b(compare|comparison|versus|vs\.?|last month|previous|decrease|drop|decline|fell|down|grow|increase|trend|why|change)\b/.test(q);
  const wantsBrands = /\b(brands?|apple|samsung|oneplus|google|pixel|xiaomi|vivo|nothing|motorola)\b/.test(q);
  const wantsSellers = /\b(sellers?|vendors?|merchants?|stores?|who.*sell|partners?)\b/.test(q);
  const wantsUnderperforming = /\b(underperform\w*|slow|unsold|zero sale|low sale|stagnant|worst|stuck|dead stock)\b/.test(q);
  const wantsPending = /\b(pending|unpaid|awaiting|backlog|open orders?|cancell?ed|returns?|status)\b/.test(q);
  const wantsChart = /\b(charts?|graphs?|plots?|visual\w*|show.*trend|line|bar|area|growth)\b/.test(q);
  const wantsGrowth = /\b(customers?|buyers?|users?|signups?|growth|seller growth)\b/.test(q);
  const wantsPrediction = /\b(predict\w*|forecast\w*|project\w*|next month|estimate\w*|expected|run.?rate|outlook|future)\b/.test(q);

  const runTool = (name: CopilotToolName): void => {
    if (tools.some((t) => t.name === name)) return;
    switch (name) {
      case 'get_financial_summary':
        tools.push({
          name,
          readOnly: true,
          period: period.label,
          summary: {
            startDate: period.startDate,
            endDate: period.endDate,
            isEmpty: period.isEmpty,
            gmvInr: period.financials.gmvInr,
            prevGmvInr: period.financials.prevGmvInr,
            gmvDeltaPct: period.financials.gmvDeltaPct,
            netPlatformRevenueInr: period.financials.netPlatformRevenueInr,
            revenueStatus: period.financials.revenueStatus,
            commissionRatePct: period.financials.commissionRatePct,
            refundsInr: period.financials.refundsInr,
            refundCount: period.counts.refunds,
            estimatedProfitInr: period.financials.estimatedProfitInr,
            profitStatus: period.financials.profitStatus,
            avgOrderValueInr: period.financials.avgOrderValueInr,
            confirmedOrders: period.counts.confirmedOrders,
            totalOrders: period.counts.orders,
          },
        });
        break;
      case 'compare_periods':
        tools.push({
          name,
          readOnly: true,
          period: `${period.label} vs ${period.prevStartDate}..${period.prevEndDate}`,
          summary: {
            currentRange: `${period.startDate} to ${period.endDate}`,
            previousRange: `${period.prevStartDate} to ${period.prevEndDate}`,
            gmvCurrentInr: period.financials.gmvInr,
            gmvPreviousInr: period.financials.prevGmvInr,
            gmvDeltaPct: period.financials.gmvDeltaPct,
            confirmedOrdersCurrent: period.counts.confirmedOrders,
            confirmedOrdersPrevious: period.counts.prevConfirmedOrders,
            confirmedOrdersDeltaPct: period.counts.confirmedOrdersDeltaPct,
            aovCurrentInr: period.financials.avgOrderValueInr,
            aovPreviousInr: period.financials.prevAvgOrderValueInr,
            aovDeltaPct: period.financials.aovDeltaPct,
            refundsCurrentInr: period.financials.refundsInr,
            refundsPreviousInr: period.financials.prevRefundsInr,
            refundsDeltaPct: period.financials.refundsDeltaPct,
            pendingOrdersCurrent: period.counts.pendingOrders,
            pendingOrdersPrevious: period.counts.prevPendingOrders,
            cancelledOrdersCurrent: period.counts.cancelledOrders,
            cancelledOrdersPrevious: period.counts.prevCancelledOrders,
            newCustomersCurrent: period.counts.newCustomers,
            newCustomersPrevious: period.counts.prevNewCustomers,
          },
        });
        break;
      case 'get_top_brands':
        tools.push({
          name,
          readOnly: true,
          period: period.label,
          summary: {
            brands: period.brands.slice(0, 8),
          },
        });
        break;
      case 'get_top_sellers':
        tools.push({
          name,
          readOnly: true,
          period: period.label,
          summary: {
            sellers: period.topSellers.slice(0, 8),
            approvedSellers: period.counts.approvedSellers,
            pendingSellers: period.counts.pendingSellers,
          },
        });
        break;
      case 'get_underperforming_products':
        tools.push({
          name,
          readOnly: true,
          period: 'Last 30 Days (available real listings)',
          summary: {
            activeListingsCount: ctx.last30Days.counts.activeListings,
            underperforming: ctx.underperformingProducts.slice(0, 8),
          },
        });
        break;
      case 'get_pending_orders_summary':
        tools.push({
          name,
          readOnly: true,
          period: ctx.last30Days.label,
          summary: {
            pendingPaymentThisPeriod: period.counts.pendingOrders,
            pendingPaymentLast30Days: ctx.last30Days.counts.pendingOrders,
            cancelledThisPeriod: period.counts.cancelledOrders,
            pendingReturnsCount: ctx.pendingReturnsCount,
            pendingSellersCount: period.counts.pendingSellers,
            statusBreakdownLast30Days: ctx.last30Days.orderStatusBreakdown,
          },
        });
        break;
      case 'get_revenue_timeseries':
        tools.push({
          name,
          readOnly: true,
          period: period.label,
          summary: {
            pointsCount: period.series.length,
            recentPoints: period.series.slice(-14),
          },
        });
        break;
      case 'get_simple_projection': {
        const elapsedDays = Math.max(1, period.dayCount);
        const dailyGmv = period.financials.gmvInr / elapsedDays;
        const projected30DayGmv = Math.round(dailyGmv * 30);
        const projected30DayOrders = Math.round((period.counts.confirmedOrders / elapsedDays) * 30);
        tools.push({
          name,
          readOnly: true,
          period: `${period.label} (linear run-rate projection)`,
          summary: {
            label: 'PREDICTION_NOT_ACTUAL',
            hasEnoughData: period.counts.confirmedOrders >= 2,
            basedOnConfirmedOrders: period.counts.confirmedOrders,
            observedDays: elapsedDays,
            avgDailyGmvInr: Math.round(dailyGmv),
            projected30DayGmvInr: period.counts.confirmedOrders >= 2 ? projected30DayGmv : null,
            projected30DayOrders: period.counts.confirmedOrders >= 2 ? projected30DayOrders : null,
            method: 'Simple linear run-rate based strictly on confirmed orders in the selected window.',
          },
        });
        break;
      }
    }
  };

  if (wantsRevenue || (!wantsBrands && !wantsSellers && !wantsUnderperforming && !wantsPending)) {
    runTool('get_financial_summary');
  }
  if (wantsCompare) runTool('compare_periods');
  if (wantsBrands) runTool('get_top_brands');
  if (wantsSellers) runTool('get_top_sellers');
  if (wantsUnderperforming) runTool('get_underperforming_products');
  if (wantsPending) runTool('get_pending_orders_summary');
  if (wantsChart || wantsRevenue || wantsCompare || wantsGrowth) runTool('get_revenue_timeseries');
  if (wantsPrediction || wantsCompare) runTool('get_simple_projection');

  // Always pick the most informative interactive Recharts chart backed by real tool data.
  let suggestedChart: CopilotChartSpec | null = null;
  if (wantsBrands && period.brands.length > 0) {
    suggestedChart = {
      type: 'bar',
      title: `Top Smartphone Brands — ${period.label}`,
      subtitle: 'Actual confirmed GMV in INR by brand',
      xKey: 'brand',
      valueUnit: 'inr',
      series: [{ key: 'gmvInr', label: 'GMV (₹)', color: '#111111', kind: 'bar' }],
      data: period.brands.slice(0, 8).map((b) => ({
        brand: b.brand,
        gmvInr: Math.round(b.gmvInr),
        unitsSold: b.unitsSold,
      })),
    };
  } else if (wantsSellers && period.topSellers.length > 0) {
    suggestedChart = {
      type: 'bar',
      title: `Top Sellers by GMV — ${period.label}`,
      subtitle: 'Actual confirmed order value in INR',
      xKey: 'seller',
      valueUnit: 'inr',
      series: [{ key: 'gmvInr', label: 'GMV (₹)', color: '#DC2626', kind: 'bar' }],
      data: period.topSellers.slice(0, 6).map((s) => ({
        seller: s.sellerName.length > 20 ? `${s.sellerName.slice(0, 19)}…` : s.sellerName,
        gmvInr: Math.round(s.gmvInr),
        orders: s.orderCount,
      })),
    };
  } else if (wantsUnderperforming && ctx.underperformingProducts.length > 0) {
    suggestedChart = {
      type: 'bar',
      title: 'Underperforming Available Listings (Last 30 Days)',
      subtitle: 'Stock on hand vs confirmed units sold',
      xKey: 'product',
      valueUnit: 'count',
      series: [
        { key: 'stockQty', label: 'Stock Qty', color: '#737373', kind: 'bar' },
        { key: 'unitsSold', label: 'Units Sold', color: '#DC2626', kind: 'bar' },
      ],
      data: ctx.underperformingProducts.slice(0, 6).map((p) => ({
        product: p.title.length > 18 ? `${p.title.slice(0, 17)}…` : p.title,
        stockQty: p.stockQty,
        unitsSold: p.unitsSold,
      })),
    };
  } else if (wantsPending && ctx.last30Days.orderStatusBreakdown.length > 0) {
    suggestedChart = {
      type: 'bar',
      title: 'Order Status Breakdown (Last 30 Days)',
      subtitle: 'Live counts across payment and fulfillment stages',
      xKey: 'status',
      valueUnit: 'count',
      series: [{ key: 'count', label: 'Orders', color: '#111111', kind: 'bar' }],
      data: ctx.last30Days.orderStatusBreakdown.map((st) => ({
        status: st.label,
        count: st.count,
      })),
    };
  } else if (wantsGrowth && period.series.length > 0) {
    suggestedChart = {
      type: 'line',
      title: `Customer & Seller Growth — ${period.label}`,
      subtitle: 'Cumulative registered accounts',
      xKey: 'label',
      valueUnit: 'count',
      series: [
        { key: 'cumulativeCustomers', label: 'Customers', color: '#111111', kind: 'line' },
        { key: 'cumulativeSellers', label: 'Sellers', color: '#DC2626', kind: 'line' },
      ],
      data: period.series.map((pt) => ({
        label: pt.label,
        cumulativeCustomers: pt.cumulativeCustomers,
        cumulativeSellers: pt.cumulativeSellers,
      })),
    };
  } else if (wantsCompare && period.series.length > 0) {
    suggestedChart = {
      type: 'composed',
      title: `Current vs Previous Period GMV — ${period.label}`,
      subtitle: `${period.startDate}..${period.endDate} compared to ${period.prevStartDate}..${period.prevEndDate}`,
      xKey: 'label',
      valueUnit: 'inr',
      series: [
        { key: 'gmvInr', label: 'Current GMV (₹)', color: '#111111', kind: 'bar' },
        { key: 'prevGmvInr', label: 'Previous GMV (₹)', color: '#A3A3A3', kind: 'line' },
      ],
      data: period.series.map((pt) => ({
        label: pt.label,
        gmvInr: Math.round(pt.gmvInr),
        prevGmvInr: Math.round(pt.prevGmvInr),
      })),
    };
  } else if ((wantsRevenue || wantsChart) && period.series.length > 0) {
    suggestedChart = {
      type: 'composed',
      title: `GMV, Platform Revenue & Refunds — ${period.label}`,
      subtitle: `Actual values in INR (${formatInr(period.financials.gmvInr)} GMV)`,
      xKey: 'label',
      valueUnit: 'inr',
      series: [
        { key: 'gmvInr', label: 'GMV (₹)', color: '#111111', kind: 'bar' },
        { key: 'refundsInr', label: 'Refunds (₹)', color: '#DC2626', kind: 'bar' },
        ...(period.financials.revenueStatus === 'configured'
          ? [{ key: 'revenueInr', label: 'Net Commission (₹)', color: '#16A34A', kind: 'line' as const }]
          : []),
      ],
      data: period.series.map((pt) => ({
        label: pt.label,
        gmvInr: Math.round(pt.gmvInr),
        refundsInr: Math.round(pt.refundsInr),
        revenueInr: Math.round(pt.revenueInr),
      })),
    };
  }

  return {
    toolCalls: tools,
    suggestedChart,
    primaryPeriod: period,
    isPredictionQuery: wantsPrediction,
  };
}
