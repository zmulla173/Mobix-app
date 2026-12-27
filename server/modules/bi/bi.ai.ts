import crypto from 'node:crypto';
import { GoogleGenAI } from '@google/genai';
import type { AnonymizedBiSnapshot, BiSummaryCadence } from '../../../src/lib/biAnalytics.ts';

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';
const CACHE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 20_000;
const QUOTA_COOLDOWN_MS = 60_000;

function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
}

export interface BiSummaryResponse {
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

export interface BiInsightsResponse {
  headline: string;
  trends: Array<{ title: string; detail: string; sentiment: 'positive' | 'neutral' | 'attention' }>;
  recommendations: Array<{ priority: 'high' | 'medium' | 'low'; action: string; rationale: string }>;
  provider: 'gemini' | 'deterministic_fallback';
  model: string | null;
  cached: boolean;
  notice: string | null;
  generatedAt: string;
}

let sharedClient: GoogleGenAI | null = null;
let sharedKey = '';
let biQuotaCooldownUntil = 0;

function getGeminiClient(): GoogleGenAI | null {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return null;
  if (!sharedClient || sharedKey !== key) {
    sharedKey = key;
    biQuotaCooldownUntil = 0;
    sharedClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return sharedClient;
}

const summaryCache = new Map<string, { data: BiSummaryResponse; expiresAt: number }>();
const insightsCache = new Map<string, { data: BiInsightsResponse; expiresAt: number }>();
const inFlightSummary = new Map<string, Promise<BiSummaryResponse>>();
const inFlightInsights = new Map<string, Promise<BiInsightsResponse>>();

function hashSnapshot(prefix: string, snapshot: AnonymizedBiSnapshot): string {
  return crypto
    .createHash('sha256')
    .update(`${prefix}:${JSON.stringify(snapshot)}`)
    .digest('hex')
    .slice(0, 32);
}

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

async function callGeminiWithBackoff(prompt: string, systemInstruction: string): Promise<string> {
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
      const isRateLimited =
        status === 429 || /429|RESOURCE_EXHAUSTED|rate limit|quota/i.test(msg);
      if (isRateLimited) {
        biQuotaCooldownUntil = Date.now() + QUOTA_COOLDOWN_MS;
        throw err;
      }
      const isRetryable =
        status === 500 || status === 502 || status === 503 || status === 504;

      if (isRetryable && attempt <= maxRetries) {
        await new Promise((r) => setTimeout(r, 800 + Math.random() * 250));
        continue;
      }
      throw err;
    }
  }
}

function buildDeterministicSummary(
  cadence: BiSummaryCadence,
  s: AnonymizedBiSnapshot,
  notice: string
): BiSummaryResponse {
  const cadenceLabel =
    cadence === 'daily' ? 'Daily' : cadence === 'weekly' ? 'Weekly' : 'Monthly';
  const gmvStr = formatInr(s.financials.gmvInr);
  const revStr =
    s.financials.netPlatformRevenueInr !== null
      ? formatInr(s.financials.netPlatformRevenueInr)
      : 'TBD (commission rate not configured)';
  const profitStr =
    s.financials.estimatedProfitInr !== null
      ? formatInr(s.financials.estimatedProfitInr)
      : 'TBD (requires commission rate)';

  if (s.isEmpty) {
    return {
      cadence,
      title: `${cadenceLabel} Business Summary — ${s.periodLabel}`,
      executiveSummary:
        `No confirmed orders or refunded payments were recorded between ${s.startDate} and ${s.endDate}. ` +
        `The marketplace currently holds ${s.counts.totalCustomers} registered customer(s), ${s.counts.approvedSellers} approved seller(s), ` +
        `${s.counts.pendingSellers} pending seller application(s), and ${s.counts.activeListings} active real listing(s) (excluding demo listings).`,
      highlights: [
        `GMV: ${gmvStr} across 0 confirmed orders.`,
        `Catalog supply: ${s.counts.activeListings} available real listing(s) of ${s.counts.totalRealListings} total.`,
        `Registered accounts: ${s.counts.newCustomers} new customer(s) and ${s.counts.newSellers} new seller(s) in this period.`,
      ],
      watchouts: [
        s.counts.pendingSellers > 0
          ? `${s.counts.pendingSellers} seller application(s) are waiting for admin approval.`
          : 'No real sales volume yet — monitor checkout conversion after launch.',
        s.financials.revenueStatus === 'TBD'
          ? 'Platform commission rate is not configured yet, so revenue and profit remain TBD.'
          : 'Ensure operating cost assumptions are updated before relying on profit margins.',
      ],
      nextActions: [
        s.counts.pendingSellers > 0
          ? 'Review and approve pending seller profiles to increase live smartphone inventory.'
          : 'Onboard initial verified smartphone sellers with real listings.',
        'Configure your marketplace commission percentage under Cost & Commission Settings.',
      ],
      provider: 'deterministic_fallback',
      model: null,
      cached: false,
      notice,
      generatedAt: new Date().toISOString(),
    };
  }

  const deltaNote =
    s.financials.gmvDeltaPct !== null
      ? `${s.financials.gmvDeltaPct >= 0 ? '+' : ''}${s.financials.gmvDeltaPct}% vs previous period`
      : 'no previous-period baseline';

  const topBrand = s.topBrands[0];
  return {
    cadence,
    title: `${cadenceLabel} Business Summary — ${s.periodLabel}`,
    executiveSummary:
      `Between ${s.startDate} and ${s.endDate}, confirmed GMV reached ${gmvStr} (${deltaNote}) from ` +
      `${s.counts.confirmedOrders} confirmed order(s) out of ${s.counts.orders} total. ` +
      `Net platform revenue is ${revStr}, refunds totaled ${formatInr(s.financials.refundsInr)}, and estimated profit is ${profitStr}.`,
    highlights: [
      `Average order value (AOV): ${formatInr(s.financials.avgOrderValueInr)}.`,
      `Customer growth: ${s.counts.newCustomers} new (${s.counts.totalCustomers} total cumulative).`,
      topBrand
        ? `Leading brand by GMV: ${topBrand.brand} (${topBrand.unitsSold} unit(s), ${formatInr(topBrand.gmvInr)}).`
        : 'No brand sales concentration data yet.',
    ],
    watchouts: [
      s.counts.pendingOrders > 0
        ? `${s.counts.pendingOrders} order(s) remain in pending payment status.`
        : 'Zero stalled pending-payment orders in this window.',
      s.counts.refunds > 0
        ? `${s.counts.refunds} refund event(s) totaled ${formatInr(s.financials.refundsInr)}.`
        : 'No refunds recorded during this window.',
    ],
    nextActions: [
      s.counts.pendingSellers > 0
        ? `Process ${s.counts.pendingSellers} pending seller application(s) to expand supply.`
        : 'Focus acquisition on top-converting smartphone brands and price bands.',
      s.financials.revenueStatus === 'TBD'
        ? 'Set a commission rate to unlock net platform revenue and profit tracking.'
        : 'Track repeat buyer rate and refund root causes week-over-week.',
    ],
    provider: 'deterministic_fallback',
    model: null,
    cached: false,
    notice,
    generatedAt: new Date().toISOString(),
  };
}

function buildDeterministicInsights(
  s: AnonymizedBiSnapshot,
  notice: string
): BiInsightsResponse {
  if (s.isEmpty) {
    return {
      headline: 'Early-stage marketplace — no real orders recorded in the selected window.',
      trends: [
        {
          title: 'Order pipeline is at zero',
          detail: `There are ${s.counts.totalRealListings} real listing(s) (${s.counts.activeListings} active) and 0 confirmed orders between ${s.startDate} and ${s.endDate}. Demo catalog data is properly excluded.`,
          sentiment: 'neutral',
        },
        {
          title: 'Supply & account readiness',
          detail: `${s.counts.totalCustomers} customer account(s), ${s.counts.approvedSellers} approved seller(s), and ${s.counts.pendingSellers} pending seller application(s) exist in the loaded data.`,
          sentiment: s.counts.activeListings > 0 ? 'positive' : 'attention',
        },
      ],
      recommendations: [
        {
          priority: 'high',
          action: 'Seed verified seller supply',
          rationale:
            s.counts.pendingSellers > 0
              ? `${s.counts.pendingSellers} seller application(s) are waiting for review.`
              : 'Approve real individual and business sellers with clear battery health and warranty details.',
        },
        {
          priority: 'medium',
          action: 'Configure commission & unit cost settings',
          rationale:
            'Platform revenue and profit stay marked TBD until your marketplace commission rate is set.',
        },
      ],
      provider: 'deterministic_fallback',
      model: null,
      cached: false,
      notice,
      generatedAt: new Date().toISOString(),
    };
  }

  const refundRate =
    s.financials.gmvInr > 0 ? (s.financials.refundsInr / s.financials.gmvInr) * 100 : 0;
  const trends: BiInsightsResponse['trends'] = [
    {
      title: 'Gross Merchandise Value momentum',
      detail:
        s.financials.gmvDeltaPct !== null
          ? `GMV moved ${s.financials.gmvDeltaPct >= 0 ? 'up' : 'down'} ${Math.abs(s.financials.gmvDeltaPct)}% to ${formatInr(s.financials.gmvInr)} across ${s.counts.confirmedOrders} confirmed order(s).`
          : `GMV reached ${formatInr(s.financials.gmvInr)} across ${s.counts.confirmedOrders} confirmed order(s) with no prior-period baseline.`,
      sentiment:
        s.financials.gmvDeltaPct !== null && s.financials.gmvDeltaPct < 0 ? 'attention' : 'positive',
    },
    {
      title: 'Refund ratio check',
      detail: `Gross refunds totaled ${formatInr(s.financials.refundsInr)} (${refundRate.toFixed(1)}% of GMV) from ${s.counts.refunds} event(s).`,
      sentiment: refundRate >= 8 ? 'attention' : 'positive',
    },
  ];

  if (s.topBrands[0]) {
    trends.push({
      title: `Top brand concentration: ${s.topBrands[0].brand}`,
      detail: `${s.topBrands[0].brand} generated ${formatInr(s.topBrands[0].gmvInr)} from ${s.topBrands[0].unitsSold} unit(s) sold.`,
      sentiment: 'neutral',
    });
  }

  const recommendations: BiInsightsResponse['recommendations'] = [
    {
      priority: s.counts.pendingOrders > 0 ? 'high' : 'medium',
      action:
        s.counts.pendingOrders > 0
          ? 'Investigate pending payment drop-offs'
          : 'Expand supply in leading smartphone brands',
      rationale:
        s.counts.pendingOrders > 0
          ? `${s.counts.pendingOrders} order(s) are stuck awaiting payment confirmation.`
          : 'Maintain stock depth where confirmed buyer demand is already proven.',
    },
    {
      priority: refundRate >= 8 ? 'high' : 'low',
      action: refundRate >= 8 ? 'Audit device grading & return causes' : 'Review commission margin settings',
      rationale:
        refundRate >= 8
          ? `Refunds are ${refundRate.toFixed(1)}% of GMV — tighten listing verification and battery reporting.`
          : 'Keep GMV, net commission revenue, and profit cleanly separated as order volume scales.',
    },
  ];

  return {
    headline: `Based on ${s.counts.confirmedOrders} confirmed order(s) and ${formatInr(s.financials.gmvInr)} GMV in ${s.periodLabel}.`,
    trends,
    recommendations,
    provider: 'deterministic_fallback',
    model: null,
    cached: false,
    notice,
    generatedAt: new Date().toISOString(),
  };
}

export async function generateBiSummary(
  cadence: BiSummaryCadence,
  snapshot: AnonymizedBiSnapshot
): Promise<BiSummaryResponse> {
  const key = hashSnapshot(`summary:${cadence}`, snapshot);
  const now = Date.now();
  const cached = summaryCache.get(key);
  if (cached && cached.expiresAt > now) {
    return { ...cached.data, cached: true };
  }
  const existing = inFlightSummary.get(key);
  if (existing) return existing;

  const task = (async (): Promise<BiSummaryResponse> => {
    try {
      if (!process.env.GEMINI_API_KEY?.trim()) {
        return buildDeterministicSummary(
          cadence,
          snapshot,
          'GEMINI_API_KEY is not configured — showing rule-based summary from real database metrics.'
        );
      }
      if (Date.now() < biQuotaCooldownUntil) {
        return buildDeterministicSummary(
          cadence,
          snapshot,
          'Gemini API rate limit cooldown active — showing verified rule-based summary.'
        );
      }

      const systemInstruction = [
        'You are a senior marketplace business analyst for Mobix (smartphone marketplace, India, INR).',
        'STRICT RULES:',
        '1. Use ONLY numbers present in the JSON snapshot. NEVER invent revenue, orders, percentages, brands, or customers.',
        '2. Clearly distinguish GMV (gross order value), Net Platform Revenue (commissions), Refunds, and Estimated Profit.',
        '3. If revenueStatus or profitStatus is "TBD", state explicitly that it is TBD because commission rate is unconfigured.',
        '4. If isEmpty is true, clearly state there are no confirmed orders yet and give practical early-stage actions.',
        '5. Return ONLY a valid JSON object matching this exact shape (no markdown):',
        '{"title":"string","executiveSummary":"string (2-3 sentences)","highlights":["string"],"watchouts":["string"],"nextActions":["string"]}',
      ].join('\n');

      const prompt = `Generate a concise ${cadence} executive business summary for this anonymized Mobix snapshot:\n${JSON.stringify(snapshot)}`;
      const rawText = await callGeminiWithBackoff(prompt, systemInstruction);
      const parsed = extractJsonObject(rawText);

      if (!parsed) {
        return buildDeterministicSummary(
          cadence,
          snapshot,
          'AI response could not be parsed cleanly — showing verified rule-based summary.'
        );
      }

      const result: BiSummaryResponse = {
        cadence,
        title: clampText(parsed.title, 120, `${cadence.toUpperCase()} Business Summary — ${snapshot.periodLabel}`),
        executiveSummary: clampText(
          parsed.executiveSummary,
          700,
          `Summary generated from ${snapshot.counts.confirmedOrders} confirmed order(s).`
        ),
        highlights: clampStringList(parsed.highlights, 5, 220),
        watchouts: clampStringList(parsed.watchouts, 4, 220),
        nextActions: clampStringList(parsed.nextActions, 4, 220),
        provider: 'gemini',
        model: getGeminiModel(),
        cached: false,
        notice: null,
        generatedAt: new Date().toISOString(),
      };
      summaryCache.set(key, { data: result, expiresAt: Date.now() + CACHE_TTL_MS });
      return result;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      const isQuota = /429|RESOURCE_EXHAUSTED|rate limit|quota/i.test(msg);
      return buildDeterministicSummary(
        cadence,
        snapshot,
        isQuota
          ? 'Gemini API rate limit or quota reached — showing verified rule-based summary instead.'
          : 'Gemini API is temporarily unavailable — showing verified rule-based summary instead.'
      );
    } finally {
      inFlightSummary.delete(key);
    }
  })();

  inFlightSummary.set(key, task);
  return task;
}

export async function generateBiInsights(
  snapshot: AnonymizedBiSnapshot
): Promise<BiInsightsResponse> {
  const key = hashSnapshot('insights', snapshot);
  const now = Date.now();
  const cached = insightsCache.get(key);
  if (cached && cached.expiresAt > now) {
    return { ...cached.data, cached: true };
  }
  const existing = inFlightInsights.get(key);
  if (existing) return existing;

  const task = (async (): Promise<BiInsightsResponse> => {
    try {
      if (!process.env.GEMINI_API_KEY?.trim()) {
        return buildDeterministicInsights(
          snapshot,
          'GEMINI_API_KEY is not configured — showing rule-based insights from real database metrics.'
        );
      }
      if (Date.now() < biQuotaCooldownUntil) {
        return buildDeterministicInsights(
          snapshot,
          'Gemini API rate limit cooldown active — showing verified rule-based insights.'
        );
      }

      const systemInstruction = [
        'You are a senior e-commerce strategist analyzing a smartphone marketplace (Mobix, INR).',
        'STRICT RULES:',
        '1. Cite ONLY metrics present in the provided JSON snapshot. Never fabricate figures or trends.',
        '2. Clearly distinguish GMV, platform commission revenue, refunds, and profit.',
        '3. If isEmpty is true, explain the early-stage status and suggest concrete launch/supply actions.',
        '4. Return ONLY a valid JSON object matching this exact shape (no markdown):',
        '{"headline":"string","trends":[{"title":"string","detail":"string","sentiment":"positive|neutral|attention"}],"recommendations":[{"priority":"high|medium|low","action":"string","rationale":"string"}]}',
      ].join('\n');

      const prompt = `Explain key business trends and suggest actionable improvements from this anonymized Mobix snapshot:\n${JSON.stringify(snapshot)}`;
      const rawText = await callGeminiWithBackoff(prompt, systemInstruction);
      const parsed = extractJsonObject(rawText);

      if (!parsed) {
        return buildDeterministicInsights(
          snapshot,
          'AI response could not be parsed cleanly — showing verified rule-based insights.'
        );
      }

      const rawTrends = Array.isArray(parsed.trends) ? parsed.trends : [];
      const trends: BiInsightsResponse['trends'] = rawTrends
        .filter((t): t is Record<string, unknown> => Boolean(t && typeof t === 'object'))
        .slice(0, 5)
        .map((t) => {
          const sentiment: 'positive' | 'neutral' | 'attention' =
            t.sentiment === 'positive' || t.sentiment === 'attention' ? t.sentiment : 'neutral';
          return {
            title: clampText(t.title, 100, 'Business trend'),
            detail: clampText(t.detail, 320, ''),
            sentiment,
          };
        })
        .filter((t) => t.detail.length > 0);

      const rawRecs = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
      const recommendations: BiInsightsResponse['recommendations'] = rawRecs
        .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
        .slice(0, 5)
        .map((r) => {
          const priority: 'high' | 'medium' | 'low' =
            r.priority === 'high' || r.priority === 'low' ? r.priority : 'medium';
          return {
            priority,
            action: clampText(r.action, 120, 'Recommended action'),
            rationale: clampText(r.rationale, 320, ''),
          };
        })
        .filter((r) => r.rationale.length > 0);

      const result: BiInsightsResponse = {
        headline: clampText(parsed.headline, 200, `Insights for ${snapshot.periodLabel}`),
        trends,
        recommendations,
        provider: 'gemini',
        model: getGeminiModel(),
        cached: false,
        notice: null,
        generatedAt: new Date().toISOString(),
      };
      insightsCache.set(key, { data: result, expiresAt: Date.now() + CACHE_TTL_MS });
      return result;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      const isQuota = /429|RESOURCE_EXHAUSTED|rate limit|quota/i.test(msg);
      return buildDeterministicInsights(
        snapshot,
        isQuota
          ? 'Gemini API rate limit or quota reached — showing verified rule-based insights instead.'
          : 'Gemini API is temporarily unavailable — showing verified rule-based insights instead.'
      );
    } finally {
      inFlightInsights.delete(key);
    }
  })();

  inFlightInsights.set(key, task);
  return task;
}
