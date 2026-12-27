import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type {
  CopilotAssistantResponse,
  CopilotChartSpec,
  CopilotContextPayload,
  CopilotHistoryTurn,
  CopilotRecommendation,
} from '../../../src/lib/copilotTypes.ts';
import { executeCopilotTools, type CopilotRoutingPlan } from './copilot.tools.ts';

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const CACHE_TTL_MS = 5 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 20_000;
const QUOTA_COOLDOWN_MS = 60_000;

function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

let sharedClient: GoogleGenAI | null = null;
let sharedKey = '';
let copilotQuotaCooldownUntil = 0;

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  if (!sharedClient || sharedKey !== key) {
    sharedKey = key;
    copilotQuotaCooldownUntil = 0;
    sharedClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedClient;
}

const responseCache = new Map<string, { data: CopilotAssistantResponse; expiresAt: number }>();
const inFlight = new Map<string, Promise<CopilotAssistantResponse>>();

function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

function clampText(val: unknown, max: number, fallback = ''): string {
  if (typeof val !== 'string') return fallback;
  return val.trim().slice(0, max);
}

function clampStringList(val: unknown, maxItems: number, maxLen: number): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map((item) => item.trim().slice(0, maxLen))
    .slice(0, maxItems);
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const cleaned = text
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

async function callGeminiCopilot(
  prompt: string,
  systemInstruction: string,
  responseSchema: Record<string, unknown>
): Promise<string> {
  const ai = getGeminiClient();
  if (!ai) {
    throw new Error('GEMINI_API_KEY_UNSET');
  }

  let attempt = 0;
  const maxRetries = 1;
  while (true) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
      try {
        const interaction: { output_text?: string } = await ai.interactions.create(
          {
            model: getGeminiModel(),
            input: prompt,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: 'low' },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: responseSchema,
            },
            store: false,
          },
          { signal: controller.signal }
        );
        return typeof interaction.output_text === 'string' ? interaction.output_text.trim() : '';
      } finally {
        clearTimeout(timer);
      }
    } catch (err: unknown) {
      attempt += 1;
      const status =
        err && typeof err === 'object' && 'status' in err
          ? Number((err as { status?: unknown }).status)
          : 0;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        status === 500 || status === 502 || status === 503 || status === 504;
      const isRateLimited =
        status === 429 || /429|RESOURCE_EXHAUSTED|rate limit|quota/i.test(msg);

      // Do not retry continuously on quota exhaustion (429) — fail fast into graceful message.
      if (isRateLimited) {
        copilotQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
        throw err;
      }
      if (isRetryable && attempt <= maxRetries) {
        await new Promise((r) => setTimeout(r, 900));
        continue;
      }
      throw err;
    }
  }
}

const COPILOT_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    answer: {
      type: 'string',
      description: 'Clear 2-4 sentence executive answer citing exact actual figures.',
    },
    actualFacts: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 5 concise verified facts taken directly from tool outputs.',
    },
    predictions: {
      type: 'array',
      items: { type: 'string' },
      description:
        'Up to 3 clearly labeled estimates, hypotheses, or linear run-rate forecasts (empty array if none).',
    },
    recommendations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          priority: { type: 'string', enum: ['high', 'medium', 'low'] },
          action: { type: 'string' },
          rationale: { type: 'string' },
        },
        required: ['priority', 'action', 'rationale'],
      },
    },
    followUps: {
      type: 'array',
      items: { type: 'string' },
      description: 'Up to 3 short follow-up questions relevant to this answer.',
    },
  },
  required: ['answer', 'actualFacts', 'predictions', 'recommendations', 'followUps'],
};

function buildDeterministicCopilotAnswer(
  question: string,
  ctx: CopilotContextPayload,
  plan: CopilotRoutingPlan,
  notice: string
): CopilotAssistantResponse {
  const q = question.toLowerCase();
  const p = plan.primaryPeriod;
  const toolsUsed = plan.toolCalls.map((t) => t.name);
  const actualFacts: string[] = [];
  const predictions: string[] = [];
  const recommendations: CopilotRecommendation[] = [];
  const followUps: string[] = [];

  const revLabel =
    p.financials.revenueStatus === 'configured' && p.financials.netPlatformRevenueInr !== null
      ? `${formatInr(p.financials.netPlatformRevenueInr)} net commission revenue (${p.financials.commissionRatePct ?? 0}% rate)`
      : 'TBD (commission rate not configured)';

  const profitLabel =
    p.financials.profitStatus === 'configured' && p.financials.estimatedProfitInr !== null
      ? formatInr(p.financials.estimatedProfitInr)
      : 'TBD (requires commission rate)';

  let answer = '';
  const chart: CopilotChartSpec | null = plan.suggestedChart;

  if (/\b(brands?)\b/.test(q)) {
    if (p.brands.length === 0) {
      answer = `No confirmed smartphone brand sales were recorded during ${p.label} (${p.startDate} to ${p.endDate}). There are currently ${p.counts.activeListings} available real listing(s) in the catalog.`;
      actualFacts.push(`Confirmed orders in ${p.label}: 0`);
      actualFacts.push(`Active real listings: ${p.counts.activeListings}`);
      recommendations.push({
        priority: 'high',
        action: 'Increase verified brand supply',
        rationale: 'Approve real seller listings across popular brands (Apple, Samsung, OnePlus) to capture initial demand.',
      });
    } else {
      const top = p.brands[0];
      const runnerUp = p.brands[1];
      answer = `${top.brand} is the top-selling brand in ${p.label} with ${formatInr(top.gmvInr)} GMV from ${top.unitsSold} unit(s) across ${top.orderCount} order(s).${
        runnerUp ? ` ${runnerUp.brand} follows with ${formatInr(runnerUp.gmvInr)} (${runnerUp.unitsSold} unit(s)).` : ''
      }`;
      p.brands.slice(0, 4).forEach((b) => {
        actualFacts.push(`${b.brand}: ${formatInr(b.gmvInr)} GMV · ${b.unitsSold} unit(s) · ${b.activeListings} active listing(s)`);
      });
      recommendations.push({
        priority: 'medium',
        action: `Keep stock depth strong for ${top.brand}`,
        rationale: `${top.brand} leads buyer demand with an average selling price of ${formatInr(top.avgPriceInr)}.`,
      });
    }
    followUps.push('Who are my top sellers?', 'Which products are underperforming?');
  } else if (/\b(sellers?|vendors?|merchants?|stores?)\b/.test(q)) {
    if (p.topSellers.length === 0) {
      answer = `No sellers have completed confirmed orders during ${p.label}. There are ${p.counts.approvedSellers} approved seller(s) and ${p.counts.pendingSellers} pending seller application(s).`;
      actualFacts.push(`Approved sellers: ${p.counts.approvedSellers}`);
      actualFacts.push(`Pending seller approvals: ${p.counts.pendingSellers}`);
      recommendations.push({
        priority: p.counts.pendingSellers > 0 ? 'high' : 'medium',
        action: p.counts.pendingSellers > 0 ? 'Review pending seller approvals' : 'Onboard verified sellers',
        rationale: 'More active verified sellers directly improves catalog liquidity and conversion.',
      });
    } else {
      const top = p.topSellers[0];
      answer = `${top.sellerName} is your top seller in ${p.label} with ${formatInr(top.gmvInr)} GMV across ${top.orderCount} confirmed order(s) (${top.unitsSold} unit(s)).`;
      p.topSellers.slice(0, 4).forEach((s) => {
        actualFacts.push(`${s.sellerName}: ${formatInr(s.gmvInr)} GMV · ${s.orderCount} order(s) · ${s.activeListings} active listing(s)`);
      });
      if (p.counts.pendingSellers > 0) {
        recommendations.push({
          priority: 'medium',
          action: `Process ${p.counts.pendingSellers} pending seller application(s)`,
          rationale: 'Adding verified sellers reduces reliance on a single top seller.',
        });
      }
    }
    followUps.push('Which smartphone brand sells the most?', 'Compare this month with last month.');
  } else if (/\b(underperform|slow|unsold|zero sale|low sale|stagnant|worst|stuck|dead stock)\b/.test(q)) {
    if (ctx.underperformingProducts.length === 0) {
      answer = 'There are no available real smartphone listings to evaluate for underperformance yet.';
      actualFacts.push(`Active real listings: ${ctx.last30Days.counts.activeListings}`);
    } else {
      const zeroCount = ctx.underperformingProducts.filter((i) => i.unitsSold === 0).length;
      answer = `Found ${ctx.underperformingProducts.length} lowest-moving available listing(s) over the last 30 days (${zeroCount} with 0 units sold).`;
      ctx.underperformingProducts.slice(0, 5).forEach((item) => {
        actualFacts.push(
          `${item.title} (${item.brand}): ${item.unitsSold} unit(s) sold · ${item.stockQty} in stock · ${formatInr(item.priceInr)} · listed ${item.daysListed}d`
        );
      });
      recommendations.push({
        priority: 'medium',
        action: 'Review pricing and photos for zero-sale listings',
        rationale: 'Listings sitting unsold with healthy stock may need sharper pricing, battery health proof, or clearer images.',
      });
    }
    followUps.push('Which smartphone brand sells the most?', "What is this month's revenue?");
  } else if (/\b(pending|unpaid|awaiting|backlog|open order|cancel|return)\b/.test(q)) {
    const pending30 = ctx.last30Days.counts.pendingOrders;
    answer = `There are ${pending30} order(s) in pending payment status over the last 30 days (${p.counts.pendingOrders} in ${p.label}), ${p.counts.cancelledOrders} cancelled order(s), and ${ctx.pendingReturnsCount} return request(s) awaiting review.`;
    actualFacts.push(`Pending payment orders (30d): ${pending30}`);
    actualFacts.push(`Pending payment orders (${p.label}): ${p.counts.pendingOrders}`);
    actualFacts.push(`Cancelled orders (${p.label}): ${p.counts.cancelledOrders}`);
    actualFacts.push(`Open/under-review return requests: ${ctx.pendingReturnsCount}`);
    if (pending30 > 0 || ctx.pendingReturnsCount > 0) {
      recommendations.push({
        priority: 'high',
        action: 'Clear pending payments and return reviews',
        rationale: 'Resolving stalled checkouts recovers GMV and speeds up customer trust.',
      });
    }
    followUps.push('Why did sales decrease?', 'Compare this month with last month.');
  } else if (/\b(compare|versus|vs\.?|last month|previous|decrease|drop|decline|fell|down|why)\b/.test(q)) {
    const deltaText =
      p.financials.gmvDeltaPct !== null
        ? `${p.financials.gmvDeltaPct >= 0 ? 'increased' : 'decreased'} by ${Math.abs(p.financials.gmvDeltaPct)}%`
        : 'has no prior-period baseline yet';
    answer = `Comparing ${p.label} (${p.startDate} to ${p.endDate}) vs the previous window (${p.prevStartDate} to ${p.prevEndDate}): GMV ${deltaText}, moving from ${formatInr(p.financials.prevGmvInr)} to ${formatInr(p.financials.gmvInr)}. Confirmed orders moved from ${p.counts.prevConfirmedOrders} to ${p.counts.confirmedOrders}.`;
    actualFacts.push(`Current GMV: ${formatInr(p.financials.gmvInr)} vs Previous: ${formatInr(p.financials.prevGmvInr)}`);
    actualFacts.push(`Confirmed orders: ${p.counts.confirmedOrders} vs Previous: ${p.counts.prevConfirmedOrders}`);
    actualFacts.push(`AOV: ${formatInr(p.financials.avgOrderValueInr)} vs Previous: ${formatInr(p.financials.prevAvgOrderValueInr)}`);
    actualFacts.push(`Gross refunds: ${formatInr(p.financials.refundsInr)} vs Previous: ${formatInr(p.financials.prevRefundsInr)}`);
    actualFacts.push(`Pending payment orders: ${p.counts.pendingOrders} vs Previous: ${p.counts.prevPendingOrders}`);

    if (p.counts.confirmedOrders >= 2) {
      const avgDaily = p.financials.gmvInr / Math.max(1, p.dayCount);
      predictions.push(
        `Simple linear run-rate estimate (NOT actual revenue): ~${formatInr(avgDaily * 30)} GMV over a 30-day pace if current order velocity continues.`
      );
    }
    if (p.financials.gmvDeltaPct !== null && p.financials.gmvDeltaPct < 0) {
      recommendations.push({
        priority: 'high',
        action: 'Check order conversion, pending checkouts, and refund spikes',
        rationale: 'GMV declined compared to the previous period; compare order volume vs AOV and review refund reasons.',
      });
    } else if (p.isEmpty) {
      predictions.push('Insufficient historical sales to explain a decrease or forecast future GMV yet.');
    }
    followUps.push('Which products are underperforming?', 'How many orders are pending?');
  } else {
    answer = p.isEmpty
      ? `No confirmed sales were recorded in ${p.label} (${p.startDate} to ${p.endDate}). GMV is ₹0, platform revenue is ${revLabel}, and estimated profit is ${profitLabel}. The marketplace currently has ${p.counts.totalCustomers} customer(s), ${p.counts.approvedSellers} approved seller(s), and ${p.counts.activeListings} active real listing(s).`
      : `In ${p.label} (${p.startDate} to ${p.endDate}), confirmed GMV is ${formatInr(p.financials.gmvInr)} across ${p.counts.confirmedOrders} confirmed order(s). Net platform revenue is ${revLabel}, gross refunds totaled ${formatInr(p.financials.refundsInr)}, and estimated operating profit is ${profitLabel}.`;
    actualFacts.push(`GMV (${p.label}): ${formatInr(p.financials.gmvInr)}`);
    actualFacts.push(`Platform revenue: ${revLabel}`);
    actualFacts.push(`Estimated profit: ${profitLabel}`);
    actualFacts.push(`Confirmed orders: ${p.counts.confirmedOrders} of ${p.counts.orders} total`);
    actualFacts.push(`Refunds: ${formatInr(p.financials.refundsInr)} (${p.counts.refunds} event(s))`);

    if (p.counts.confirmedOrders >= 2) {
      const daily = p.financials.gmvInr / Math.max(1, p.dayCount);
      predictions.push(
        `Estimate (not actual recorded revenue): at ${formatInr(daily)}/day pace, a 30-day GMV run-rate is roughly ${formatInr(daily * 30)}.`
      );
    }
    recommendations.push({
      priority: p.financials.revenueStatus === 'TBD' ? 'high' : 'medium',
      action:
        p.financials.revenueStatus === 'TBD'
          ? 'Configure your commission rate in BI settings'
          : 'Monitor refund ratio and pending payment orders',
      rationale:
        p.financials.revenueStatus === 'TBD'
          ? 'Platform revenue and operating profit stay honestly marked TBD until a commission percentage is set.'
          : 'Protecting net commission margin depends on low refund rates and strong checkout completion.',
    });
    followUps.push('Compare this month with last month.', 'Which smartphone brand sells the most?');
  }

  return {
    answer,
    actualFacts,
    predictions,
    recommendations,
    chart,
    followUps,
    toolsUsed,
    provider: 'deterministic_fallback',
    model: null,
    cached: false,
    notice,
    isDemoPreview: ctx.isDemoPreview,
    generatedAt: new Date().toISOString(),
  };
}

export async function runAdminCopilotQuery(params: {
  question: string;
  history: CopilotHistoryTurn[];
  context: CopilotContextPayload;
}): Promise<CopilotAssistantResponse> {
  const cleanQuestion = params.question.trim().slice(0, 500);
  const recentHistory = params.history.slice(-6);
  const plan = executeCopilotTools(cleanQuestion, params.context);

  const cacheKey = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        q: cleanQuestion.toLowerCase(),
        h: recentHistory.map((h) => `${h.role}:${h.content.slice(0, 120)}`),
        src: params.context.sourceLabel,
        demo: params.context.isDemoPreview,
        mGmv: params.context.monthly.financials.gmvInr,
        mOrders: params.context.monthly.counts.orders,
        d30Pend: params.context.last30Days.counts.pendingOrders,
      })
    )
    .digest('hex')
    .slice(0, 32);

  const now = Date.now();
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expiresAt > now) {
    return { ...cached.data, cached: true };
  }
  const existing = inFlight.get(cacheKey);
  if (existing) return existing;

  const task = (async (): Promise<CopilotAssistantResponse> => {
    try {
      if (!process.env.GEMINI_API_KEY?.trim()) {
        return buildDeterministicCopilotAnswer(
          cleanQuestion,
          params.context,
          plan,
          'GEMINI_API_KEY is not configured — answering with verified read-only analytics tools.'
        );
      }

      if (Date.now() < copilotQuotaCooldownUntil) {
        return buildDeterministicCopilotAnswer(
          cleanQuestion,
          params.context,
          plan,
          'Gemini API rate limit cooldown active — answering immediately with verified read-only analytics tools.'
        );
      }

      const systemInstruction = [
        'You are the Mobix AI Admin Copilot for a smartphone marketplace (India, INR).',
        'You only have READ-ONLY analytics tools executed by the backend.',
        'STRICT RULES:',
        '1. Use ONLY exact numbers present in the tool outputs below. NEVER invent revenue, orders, percentages, brands, sellers, or products.',
        '2. Clearly distinguish GMV (gross order value), Net Platform Revenue (commissions), Refunds, and Estimated Profit.',
        '3. If revenueStatus or profitStatus is "TBD", explicitly say it is TBD because commission rate is not configured.',
        '4. Put verified numbers from tools inside "actualFacts". Put ANY forecasts, linear run-rate estimates, or plausible hypotheses strictly inside "predictions" labeled as estimates/hypotheses (never as actual recorded facts).',
        '5. If data is empty (zero orders), say so plainly and recommend practical next steps.',
        '6. Give concrete, actionable recommendations ranked high/medium/low priority.',
        '7. Return clean plain text (no raw HTML, no markdown tables). Respond strictly in JSON matching the schema.',
      ].join('\n');

      const prompt = [
        `Data source: ${params.context.sourceLabel}${params.context.isDemoPreview ? ' (ISOLATED DEMO PREVIEW — NOT REAL TRANSACTIONS)' : ''}`,
        recentHistory.length > 0
          ? `Recent conversation:\n${recentHistory
              .map((h) => `${h.role === 'user' ? 'Admin' : 'Copilot'}: ${h.content.slice(0, 350)}`)
              .join('\n')}`
          : '',
        `Admin question: ${cleanQuestion}`,
        `Read-only tool results (authoritative source of truth):\n${JSON.stringify(plan.toolCalls)}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const raw = await callGeminiCopilot(prompt, systemInstruction, COPILOT_RESPONSE_SCHEMA);
      const parsed = extractJsonObject(raw);
      if (!parsed || typeof parsed.answer !== 'string' || !parsed.answer.trim()) {
        return buildDeterministicCopilotAnswer(
          cleanQuestion,
          params.context,
          plan,
          'AI response format was incomplete — showing verified read-only analytics summary.'
        );
      }

      const rawRecs = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
      const recommendations: CopilotRecommendation[] = rawRecs
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .slice(0, 4)
        .map((r) => {
          const priority: 'high' | 'medium' | 'low' =
            r.priority === 'high' || r.priority === 'low' ? r.priority : 'medium';
          return {
            priority,
            action: clampText(r.action, 120, 'Review marketplace metric'),
            rationale: clampText(r.rationale, 280, ''),
          };
        })
        .filter((r) => r.rationale.length > 0);

      const result: CopilotAssistantResponse = {
        answer: clampText(parsed.answer, 1200, 'Unable to summarize tool results.'),
        actualFacts: clampStringList(parsed.actualFacts, 6, 220),
        predictions: clampStringList(parsed.predictions, 4, 240),
        recommendations,
        chart: plan.suggestedChart,
        followUps: clampStringList(parsed.followUps, 3, 90),
        toolsUsed: plan.toolCalls.map((t) => t.name),
        provider: 'gemini',
        model: getGeminiModel(),
        cached: false,
        notice: null,
        isDemoPreview: params.context.isDemoPreview,
        generatedAt: new Date().toISOString(),
      };

      responseCache.set(cacheKey, { data: result, expiresAt: Date.now() + CACHE_TTL_MS });
      return result;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      const isQuota = /429|RESOURCE_EXHAUSTED|rate limit|quota/i.test(msg);
      return buildDeterministicCopilotAnswer(
        cleanQuestion,
        params.context,
        plan,
        isQuota
          ? 'Gemini API rate limit or quota reached — answering with verified read-only database tools instead.'
          : 'Gemini API is temporarily unavailable — answering with verified read-only database tools instead.'
      );
    } finally {
      inFlight.delete(cacheKey);
    }
  })();

  inFlight.set(cacheKey, task);
  return task;
}
