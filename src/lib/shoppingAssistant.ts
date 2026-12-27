import { formatMoney } from '../config/regions.ts';
import type { PhoneListing } from '../types/domain.ts';

export type ShoppingLanguage = 'en' | 'hi' | 'hinglish';
export type ShoppingLanguagePreference = 'auto' | ShoppingLanguage;

export type ShoppingRequirement =
  | 'camera'
  | 'gaming'
  | 'battery'
  | 'compact'
  | 'value'
  | '5g'
  | 'storage';

export interface ShoppingHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface ComparisonPhoneSummary {
  id: string;
  title: string;
  brand: string;
  listingType: PhoneListing['listingType'];
  conditionGrade: string;
  priceMinor: number;
  currency: string;
  stockQty: number;
  isMockData: boolean;
}

export interface ComparisonSpecRow {
  label: string;
  values: string[];
}

export interface ShoppingComparisonData {
  phones: ComparisonPhoneSummary[];
  rows: ComparisonSpecRow[];
  disclaimer: string;
}

export interface PreliminaryResaleEstimate {
  queryLabel: string;
  conditionLabel: string;
  currency: 'INR';
  lowMinor: number | null;
  highMinor: number | null;
  comparableCount: number;
  comparableTitles: string[];
  isPreliminary: true;
  isGuaranteed: false;
  disclaimer: string;
  actionRoute: 'sell' | 'exchange';
}

export interface OrderStatusSummary {
  orderNumber: string;
  status: string;
  totalLabel: string;
  itemCount: number;
  createdAt: string;
}

export interface ShoppingActionRoute {
  route:
    | 'home'
    | 'browse'
    | 'compare'
    | 'sell'
    | 'demo-seller'
    | 'exchange'
    | 'orders'
    | 'account'
    | 'auth'
    | 'support'
    | 'cart'
    | 'wishlist';
  label: string;
}

const DEVANAGARI_RE = /[\u0900-\u097F]/;

const HINGLISH_TOKENS = [
  'mujhe',
  'mera',
  'meri',
  'mere',
  'chahiye',
  'dikhao',
  'batao',
  'bataye',
  'bechna',
  'kharidna',
  'khareedna',
  'kitna',
  'kitne',
  'kahan',
  'milega',
  'milta',
  'ke andar',
  'se kam',
  'se zyada',
  'purana',
  'purane',
  'naya',
  'naye',
  'accha',
  'achha',
  'badhiya',
  'sasta',
  'saste',
  'mehnga',
  'tulna',
  'fark',
  'wala',
  'wale',
  'wali',
  'hai',
  'kya',
  'kaise',
  'kaun',
  'kon',
  'konsa',
  'kaunsa',
  'kripya',
  'yaar',
  'bhai',
  'paisa',
  'rupaye',
  'rupees',
  'tak',
  'bhi',
  'aur',
  'nahi',
  'karna',
  'karein',
  'karen',
];

/**
 * Detects whether the user wrote in English, Hindi (Devanagari), or Hinglish.
 */
export function detectShoppingLanguage(text: string): ShoppingLanguage {
  if (DEVANAGARI_RE.test(text)) {
    return 'hi';
  }
  const lower = ` ${text.toLowerCase().replace(/[?,!.।;:()]/g, ' ')} `;
  let hits = 0;
  for (const token of HINGLISH_TOKENS) {
    if (token.includes(' ')) {
      if (lower.includes(` ${token} `)) hits += 2;
    } else if (lower.includes(` ${token} `)) {
      hits += 1;
    }
  }
  return hits >= 2 ? 'hinglish' : 'en';
}

export function resolveShoppingLanguage(
  text: string,
  preference?: ShoppingLanguagePreference
): ShoppingLanguage {
  if (preference === 'en' || preference === 'hi' || preference === 'hinglish') {
    return preference;
  }
  return detectShoppingLanguage(text);
}

/**
 * Normalizes Devanagari digits (०-९) to ASCII digits (0-9) for reliable price/PIN extraction.
 */
export function normalizeIndicDigits(text: string): string {
  const map: Record<string, string> = {
    '०': '0',
    '१': '1',
    '२': '2',
    '३': '3',
    '४': '4',
    '५': '5',
    '६': '6',
    '७': '7',
    '८': '8',
    '९': '9',
  };
  return text.replace(/[०-९]/g, (d) => map[d] ?? d);
}

function parseAmountToken(rawNum: string, suffix?: string): number {
  const base = Number(rawNum.replace(/,/g, ''));
  if (!Number.isFinite(base) || base <= 0) return 0;
  if (suffix && /^k$/i.test(suffix)) return Math.round(base * 1000);
  if (suffix && /^(l|lakh|lakhs)$/i.test(suffix)) return Math.round(base * 100_000);
  return Math.round(base);
}

/**
 * Extracts optional min/max INR budget from English, Hindi, or Hinglish text.
 */
export function extractBudgetInr(rawText: string): {
  minPriceInr?: number;
  maxPriceInr?: number;
} {
  const text = normalizeIndicDigits(rawText).replace(/,/g, '');

  // Range: "between 20000 and 45000", "20k to 40k", "25000-50000"
  const rangeMatch = text.match(
    /(?:between\s+)?(?:₹|rs\.?|inr)?\s*(\d{2,6}(?:\.\d+)?)\s*(k|l|lakh|lakhs)?\s*(?:to|and|-|से)\s*(?:₹|rs\.?|inr)?\s*(\d{2,6}(?:\.\d+)?)\s*(k|l|lakh|lakhs)?/i
  );
  if (rangeMatch) {
    const a = parseAmountToken(rangeMatch[1], rangeMatch[2]);
    const b = parseAmountToken(rangeMatch[3], rangeMatch[4]);
    // Ignore tiny ranges like "8-12 hours"
    if (a >= 3000 && b >= 3000 && b >= a) {
      return { minPriceInr: a, maxPriceInr: b };
    }
  }

  // Hinglish / Hindi ceiling: "30000 ke andar", "35k tak", "40000 से कम", "50000 ke niche"
  const postCeiling = text.match(
    /(?:₹|rs\.?|inr)?\s*(\d{2,6}(?:\.\d+)?)\s*(k|l|lakh|lakhs)?\s*(?:ke andar|ke neeche|ke niche|tak|se kam|ke budget|budget mein|में|तक|से कम|के अंदर|के नीचे)/i
  );
  if (postCeiling) {
    const val = parseAmountToken(postCeiling[1], postCeiling[2]);
    if (val >= 3000 && val <= 500_000) return { maxPriceInr: val };
  }

  // English prefix ceiling: "under 35000", "below ₹40k", "max 60000", "budget 25000"
  const preCeiling = text.match(
    /(?:under|below|max|maximum|upto|up to|budget|less than|within|around)\s*(?:₹|rs\.?|inr)?\s*(\d{2,6}(?:\.\d+)?)\s*(k|l|lakh|lakhs)?/i
  );
  if (preCeiling) {
    const val = parseAmountToken(preCeiling[1], preCeiling[2]);
    if (val >= 3000 && val <= 500_000) return { maxPriceInr: val };
  }

  // Minimum: "above 30000", "over 40k", "30000 se zyada", "30000 से ऊपर"
  const minMatch =
    text.match(/(?:above|over|min|minimum|more than)\s*(?:₹|rs\.?|inr)?\s*(\d{2,6}(?:\.\d+)?)\s*(k|l|lakh|lakhs)?/i) ??
    text.match(/(?:₹|rs\.?|inr)?\s*(\d{2,6}(?:\.\d+)?)\s*(k|l|lakh|lakhs)?\s*(?:se zyada|se upar|से ज़्यादा|से ऊपर)/i);
  if (minMatch) {
    const val = parseAmountToken(minMatch[1], minMatch[2]);
    if (val >= 3000 && val <= 500_000) return { minPriceInr: val };
  }

  return {};
}

const BRAND_ALIAS_MAP: ReadonlyArray<{ brand: string; tokens: string[] }> = [
  { brand: 'Apple', tokens: ['apple', 'iphone', 'एप्पल', 'आईफोन', 'आइफोन'] },
  { brand: 'Samsung', tokens: ['samsung', 'galaxy', 'सैमसंग', 'गैलेक्सी'] },
  { brand: 'Google', tokens: ['google', 'pixel', 'गूगल', 'पिक्सेल'] },
  { brand: 'OnePlus', tokens: ['oneplus', 'one plus', 'वनप्लस'] },
  { brand: 'Xiaomi', tokens: ['xiaomi', 'redmi', 'poco', 'mi ', 'शाओमी', 'रेडमी'] },
  { brand: 'Nothing', tokens: ['nothing', 'नथिंग'] },
  { brand: 'Vivo', tokens: ['vivo', 'वीवो'] },
  { brand: 'Oppo', tokens: ['oppo', 'ओप्पो'] },
  { brand: 'Realme', tokens: ['realme', 'रियलमी'] },
  { brand: 'Motorola', tokens: ['motorola', 'moto', 'मोटोरोला'] },
];

export function extractBrand(text: string): string | undefined {
  const lower = ` ${text.toLowerCase()} `;
  for (const entry of BRAND_ALIAS_MAP) {
    if (entry.tokens.some((t) => lower.includes(t))) {
      return entry.brand;
    }
  }
  return undefined;
}

export function extractBrandsMentioned(text: string): string[] {
  const lower = ` ${text.toLowerCase()} `;
  const found: string[] = [];
  for (const entry of BRAND_ALIAS_MAP) {
    if (entry.tokens.some((t) => lower.includes(t)) && !found.includes(entry.brand)) {
      found.push(entry.brand);
    }
  }
  return found;
}

export function extractListingType(text: string): 'new' | 'used' | 'refurbished' | undefined {
  const lower = text.toLowerCase();
  if (/(refurbished|refurb|certified pre-?owned|रिफर्बिश्ड|रिफरबिश्ड)/i.test(lower)) {
    return 'refurbished';
  }
  if (/(\bused\b|second\s*hand|pre-?owned|purana|purane|पुराना|पुराने|सेकंड\s*हैंड)/i.test(lower)) {
    return 'used';
  }
  if (
    /(\bnew phone\b|\bbrand new\b|\bnew\b|\bnaya\b|\bnaye\b|नया|नए|ब्रांड न्यू)/i.test(lower) &&
    !/\bnew\s+chat\b/i.test(lower)
  ) {
    return 'new';
  }
  return undefined;
}

export function extractRequirement(text: string): ShoppingRequirement | undefined {
  const lower = text.toLowerCase();
  if (/(camera|photo|photography|selfie|video|कैमरा|फोटो|सेल्फी)/i.test(lower)) return 'camera';
  if (/(gaming|game|bgmi|pubg|cod|performance|processor|गेमिंग|गेम)/i.test(lower)) return 'gaming';
  if (/(battery|backup|mah|charging|बैटरी|चार्जिंग)/i.test(lower)) return 'battery';
  if (/(compact|small|lightweight|छोटा|हल्का)/i.test(lower)) return 'compact';
  if (/(5g|five g|५जी)/i.test(lower)) return '5g';
  if (/(storage|256gb|512gb|1tb|memory|स्टोरेज|मेमोरी)/i.test(lower)) return 'storage';
  if (/(value|cheap|cheapest|affordable|sasta|saste|budget|सस्ता|सस्ते|बजट)/i.test(lower)) {
    return 'value';
  }
  return undefined;
}

/**
 * Extracts phone model names or matching listings mentioned in a message.
 * Only ever returns real listings from `phones`.
 */
export function findMentionedPhones(text: string, phones: PhoneListing[]): PhoneListing[] {
  const lower = text.toLowerCase();
  const normalized = lower.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ');
  const matches: Array<{ phone: PhoneListing; score: number }> = [];

  for (const phone of phones) {
    const modelNorm = phone.model.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
    const titleNorm = phone.title.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').trim();
    let score = 0;

    if (titleNorm && normalized.includes(titleNorm)) {
      score += 100;
    } else if (modelNorm && normalized.includes(modelNorm)) {
      score += 80;
    } else {
      const modelTokens = modelNorm.split(' ').filter((t) => t.length >= 2);
      const tokenHits = modelTokens.filter((t) => normalized.split(' ').includes(t)).length;
      if (modelTokens.length >= 2 && tokenHits >= 2) {
        score += tokenHits * 15;
      } else if (modelTokens.length === 1 && tokenHits === 1 && modelTokens[0].length >= 4) {
        score += 20;
      }
      // Match shorthands like "s24 ultra", "pixel 8", "iphone 15", "oneplus 12"
      const shortModel = modelNorm.replace(/^(apple|samsung|google|oneplus|xiaomi|nothing)\s+/, '');
      if (shortModel.length >= 4 && normalized.includes(shortModel)) {
        score += 60;
      }
    }

    if (score > 0) {
      matches.push({ phone, score });
    }
  }

  return matches
    .sort((a, b) => b.score - a.score || a.phone.price.amountMinor - b.phone.price.amountMinor)
    .map((m) => m.phone);
}

/**
 * Ranks real listings for a user requirement using only actual listing specs.
 * Never fabricates specs or ratings.
 */
export function rankPhonesByRequirement(
  phones: PhoneListing[],
  requirement?: ShoppingRequirement
): PhoneListing[] {
  const scored = phones.map((phone) => {
    let score = 0;
    const batteryPct = phone.battery.healthPct ?? 0;
    const ramGb = phone.ramGb ?? 0;
    const storageGb = phone.storageGb ?? 0;
    const priceMinor = phone.price.amountMinor;
    const specText = Object.values(phone.specs ?? {})
      .join(' ')
      .toLowerCase();

    if (phone.seller.isVerified) score += 2;
    if (phone.stockQty > 0) score += 2;

    switch (requirement) {
      case 'camera': {
        const mpMatch = specText.match(/(\d{2,3})\s*mp/i);
        if (mpMatch) score += Number(mpMatch[1]) * 0.25;
        if (/pro|ultra|pixel|iphone/i.test(phone.model)) score += 12;
        if (/ois|telephoto|periscope|zeiss|hasselblad|leica/i.test(specText)) score += 10;
        break;
      }
      case 'gaming': {
        score += ramGb * 3;
        if (/snapdragon\s*8|a1[678]\s*pro|dimensity\s*9|tensor\s*g[34]|120\s*hz/i.test(specText)) {
          score += 20;
        }
        score += batteryPct * 0.1;
        break;
      }
      case 'battery': {
        const mah = phone.batteryCapacityMah ?? Number(specText.match(/(\d{4})\s*mah/i)?.[1] ?? 0);
        if (mah > 0) score += mah * 0.01;
        score += batteryPct * 0.5;
        if (phone.listingType === 'new') score += 8;
        break;
      }
      case 'storage': {
        score += storageGb * 0.2;
        score += ramGb;
        break;
      }
      case '5g': {
        if (/5g/i.test(specText)) score += 25;
        break;
      }
      case 'compact': {
        const sizeMatch = specText.match(/(\d\.\d)\s*(?:"|inch|in)/i);
        if (sizeMatch) {
          const inches = Number(sizeMatch[1]);
          if (inches > 0) score += Math.max(0, (7.0 - inches) * 20);
        }
        break;
      }
      case 'value': {
        score += Math.max(0, 100 - priceMinor / 100_000);
        score += batteryPct * 0.2;
        score += storageGb * 0.05;
        break;
      }
      default: {
        score += batteryPct * 0.1;
        score += ramGb * 0.5;
        break;
      }
    }

    return { phone, score };
  });

  return scored
    .sort((a, b) => b.score - a.score || a.phone.price.amountMinor - b.phone.price.amountMinor)
    .map((s) => s.phone);
}

function getSpecValue(specs: Record<string, string>, keys: string[]): string {
  for (const [k, v] of Object.entries(specs ?? {})) {
    const lk = k.toLowerCase();
    if (keys.some((needle) => lk.includes(needle)) && String(v ?? '').trim()) {
      return String(v).trim();
    }
  }
  return 'Not listed';
}

/**
 * Builds a grounded side-by-side comparison table strictly from real listing fields.
 */
export function buildPhoneComparison(phones: PhoneListing[]): ShoppingComparisonData | null {
  const unique: PhoneListing[] = [];
  for (const p of phones) {
    if (!unique.some((existing) => existing.id === p.id)) unique.push(p);
    if (unique.length === 4) break;
  }
  if (unique.length < 2) return null;

  const val = (v?: string | number | null): string => {
    if (v === null || v === undefined || String(v).trim() === '') return 'Not listed';
    return String(v);
  };

  return {
    phones: unique.map((p) => ({
      id: p.id,
      title: p.title,
      brand: p.brand,
      listingType: p.listingType,
      conditionGrade: p.conditionGrade,
      priceMinor: p.price.amountMinor,
      currency: p.price.currency,
      stockQty: p.stockQty,
      isMockData: Boolean(p.isMockData || p.isDemo),
    })),
    rows: [
      { label: 'Price', values: unique.map((p) => formatMoney(p.price)) },
      { label: 'Listing Type', values: unique.map((p) => p.listingType) },
      { label: 'Condition', values: unique.map((p) => val(p.conditionGrade)) },
      {
        label: 'Battery Health',
        values: unique.map((p) =>
          p.battery.healthPct !== null && p.battery.healthPct !== undefined
            ? `${p.battery.healthPct}% (${p.battery.source.replace(/_/g, ' ')})`
            : `Not listed (${p.battery.source.replace(/_/g, ' ')})`
        ),
      },
      {
        label: 'Storage / RAM',
        values: unique.map((p) => `${val(p.storageGb)} GB / ${val(p.ramGb)} GB`),
      },
      { label: 'Display', values: unique.map((p) => getSpecValue(p.specs, ['display', 'screen'])) },
      {
        label: 'Processor',
        values: unique.map((p) => getSpecValue(p.specs, ['chip', 'processor', 'soc', 'cpu'])),
      },
      {
        label: 'Camera',
        values: unique.map((p) => getSpecValue(p.specs, ['camera', 'rear'])),
      },
      {
        label: 'Battery Capacity',
        values: unique.map((p) =>
          p.batteryCapacityMah
            ? `${p.batteryCapacityMah} mAh`
            : getSpecValue(p.specs, ['battery'])
        ),
      },
      {
        label: 'Network',
        values: unique.map((p) => getSpecValue(p.specs, ['network', 'connect', '5g', 'sim'])),
      },
      { label: 'Warranty', values: unique.map((p) => val(p.warranty.summary)) },
      { label: 'Stock', values: unique.map((p) => `${p.stockQty} available`) },
      {
        label: 'Seller',
        values: unique.map((p) => `${p.seller.displayName}${p.seller.isVerified ? ' (Verified)' : ''}`),
      },
    ],
    disclaimer:
      'Values are read directly from active Mobix listings. "Not listed" means the seller has not supplied that specification.',
  };
}

/**
 * Estimates a preliminary, NON-GUARANTEED resale or exchange price range using ONLY
 * comparable active marketplace listings. If no comparable listings exist, returns null
 * bounds instead of fabricating numbers.
 */
export function estimatePreliminaryResalePrice(params: {
  phones: PhoneListing[];
  query: string;
  condition?: 'new' | 'used' | 'refurbished';
  actionRoute?: 'sell' | 'exchange';
}): PreliminaryResaleEstimate {
  const actionRoute = params.actionRoute ?? 'sell';
  const condition = params.condition ?? 'used';
  const conditionLabel =
    condition === 'new' ? 'Like New / Sealed' : condition === 'refurbished' ? 'Refurbished' : 'Used';

  const mentioned = findMentionedPhones(params.query, params.phones);
  let comparables = mentioned;
  if (comparables.length === 0) {
    const brand = extractBrand(params.query);
    if (brand) {
      comparables = params.phones.filter((p) => p.brand.toLowerCase() === brand.toLowerCase());
    }
  }

  const queryLabel =
    mentioned.length > 0
      ? mentioned[0].model
      : extractBrand(params.query)
        ? `${extractBrand(params.query)} smartphone`
        : params.query.trim().slice(0, 60) || 'your smartphone';

  if (comparables.length === 0) {
    return {
      queryLabel,
      conditionLabel,
      currency: 'INR',
      lowMinor: null,
      highMinor: null,
      comparableCount: 0,
      comparableTitles: [],
      isPreliminary: true,
      isGuaranteed: false,
      actionRoute,
      disclaimer:
        'Preliminary estimate unavailable: no matching active listings found in Mobix to compare against. Submit your phone details on the Sell or Exchange page for a manual review.',
    };
  }

  const prices = comparables.map((p) => p.price.amountMinor).sort((a, b) => a - b);
  const medianMinor = prices[Math.floor(prices.length / 2)];
  const minPriceMinor = prices[0];
  const baseMinor = Math.round(medianMinor * 0.65 + minPriceMinor * 0.35);

  const [lowFactor, highFactor] =
    condition === 'new' ? [0.72, 0.85] : condition === 'refurbished' ? [0.6, 0.74] : [0.48, 0.66];

  const roundTo500Inr = (minor: number): number =>
    Math.max(500_00, Math.round(minor / 50_000) * 50_000);
  const lowMinor = roundTo500Inr(baseMinor * lowFactor);
  const highMinor = Math.max(lowMinor + 1000_00, roundTo500Inr(baseMinor * highFactor));

  return {
    queryLabel,
    conditionLabel,
    currency: 'INR',
    lowMinor,
    highMinor,
    comparableCount: comparables.length,
    comparableTitles: comparables.slice(0, 3).map((p) => p.title),
    isPreliminary: true,
    isGuaranteed: false,
    actionRoute,
    disclaimer:
      'Preliminary estimate only — NOT a guaranteed offer. Final valuation depends on physical inspection, battery health, IMEI check, accessories, and marketplace pricing rules (TBD).',
  };
}

/**
 * Validates and sanitizes an optional public catalog snapshot from the storefront.
 * Strictly strips any unexpected fields and caps array length to prevent abuse.
 */
export function sanitizeCatalogSnapshot(raw: unknown): PhoneListing[] {
  if (!Array.isArray(raw)) return [];
  const safe: PhoneListing[] = [];

  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<PhoneListing>;
    if (
      typeof rec.id !== 'string' ||
      !rec.id.trim() ||
      typeof rec.title !== 'string' ||
      !rec.title.trim() ||
      typeof rec.brand !== 'string' ||
      typeof rec.model !== 'string' ||
      !rec.price ||
      typeof rec.price.amountMinor !== 'number' ||
      !Number.isFinite(rec.price.amountMinor) ||
      rec.price.amountMinor < 0
    ) {
      continue;
    }

    const listingType: PhoneListing['listingType'] =
      rec.listingType === 'new' || rec.listingType === 'used' || rec.listingType === 'refurbished'
        ? rec.listingType
        : 'used';

    const conditionGrade: PhoneListing['conditionGrade'] =
      rec.conditionGrade === 'mint' ||
      rec.conditionGrade === 'excellent' ||
      rec.conditionGrade === 'good' ||
      rec.conditionGrade === 'fair' ||
      rec.conditionGrade === 'ungraded'
        ? rec.conditionGrade
        : 'good';

    const specsSafe: Record<string, string> = {};
    if (rec.specs && typeof rec.specs === 'object') {
      for (const [k, v] of Object.entries(rec.specs).slice(0, 20)) {
        if (typeof v === 'string' && v.trim()) {
          specsSafe[k.slice(0, 40)] = v.slice(0, 120);
        }
      }
    }

    const createdAt =
      typeof rec.createdAt === 'string' ? rec.createdAt.slice(0, 40) : new Date().toISOString();

    safe.push({
      id: rec.id.slice(0, 80),
      slug: typeof rec.slug === 'string' ? rec.slug.slice(0, 120) : rec.id.slice(0, 80),
      title: rec.title.slice(0, 140),
      brand: rec.brand.slice(0, 60),
      model: rec.model.slice(0, 100),
      listingType,
      conditionGrade,
      ramGb:
        typeof rec.ramGb === 'number' && Number.isFinite(rec.ramGb)
          ? Math.max(0, Math.min(64, Math.round(rec.ramGb)))
          : 0,
      storageGb:
        typeof rec.storageGb === 'number' && Number.isFinite(rec.storageGb)
          ? Math.max(0, Math.min(2048, Math.round(rec.storageGb)))
          : 0,
      color: typeof rec.color === 'string' ? rec.color.slice(0, 40) : '',
      specs: specsSafe,
      battery: {
        healthPct:
          rec.battery &&
          typeof rec.battery.healthPct === 'number' &&
          Number.isFinite(rec.battery.healthPct)
            ? Math.max(0, Math.min(100, Math.round(rec.battery.healthPct)))
            : null,
        source:
          rec.battery?.source === 'manufacturer_diagnostic' ||
          rec.battery?.source === 'inspection_partner' ||
          rec.battery?.source === 'seller_declared' ||
          rec.battery?.source === 'unverified'
            ? rec.battery.source
            : 'unverified',
        verifiedAt:
          typeof rec.battery?.verifiedAt === 'string' ? rec.battery.verifiedAt.slice(0, 40) : null,
      },
      warranty: {
        durationMonths:
          typeof rec.warranty?.durationMonths === 'number' ? rec.warranty.durationMonths : null,
        provider:
          rec.warranty?.provider === 'manufacturer' ||
          rec.warranty?.provider === 'mobix' ||
          rec.warranty?.provider === 'seller' ||
          rec.warranty?.provider === 'none' ||
          rec.warranty?.provider === 'tbd'
            ? rec.warranty.provider
            : 'tbd',
        summary:
          typeof rec.warranty?.summary === 'string' ? rec.warranty.summary.slice(0, 120) : 'TBD',
      },
      price: {
        amountMinor: Math.round(rec.price.amountMinor),
        currency: 'INR',
      },
      countryCode: 'IN',
      stockQty:
        typeof rec.stockQty === 'number' && Number.isFinite(rec.stockQty)
          ? Math.max(0, Math.min(999, Math.round(rec.stockQty)))
          : 0,
      status: 'available',
      seller: {
        id: typeof rec.seller?.id === 'string' ? rec.seller.id.slice(0, 80) : 'seller',
        displayName:
          typeof rec.seller?.displayName === 'string'
            ? rec.seller.displayName.slice(0, 80)
            : 'Marketplace Seller',
        sellerType:
          rec.seller?.sellerType === 'business' ||
          rec.seller?.sellerType === 'mobix_direct' ||
          rec.seller?.sellerType === 'individual'
            ? rec.seller.sellerType
            : 'individual',
        isVerified: Boolean(rec.seller?.isVerified),
      },
      media: Array.isArray(rec.media)
        ? rec.media.slice(0, 2).map((m, idx) => ({
            id: typeof m?.id === 'string' ? m.id.slice(0, 60) : `m_${idx}`,
            phoneId: rec.id!.slice(0, 80),
            mediaType: 'photo',
            url:
              typeof m?.url === 'string' && /^(https?:\/\/|\/|data:image\/)/i.test(m.url)
                ? m.url.slice(0, 500)
                : '',
            altText:
              typeof m?.altText === 'string' ? m.altText.slice(0, 120) : rec.title!.slice(0, 120),
            sortOrder: idx,
            isPrimary: Boolean(m?.isPrimary ?? idx === 0),
          }))
        : [],
      batteryCapacityMah:
        typeof rec.batteryCapacityMah === 'number' && Number.isFinite(rec.batteryCapacityMah)
          ? rec.batteryCapacityMah
          : null,
      isMockData: Boolean(rec.isMockData),
      isDemo: Boolean(rec.isDemo),
      createdAt,
      updatedAt: typeof rec.updatedAt === 'string' ? rec.updatedAt.slice(0, 40) : createdAt,
    });
  }

  return safe;
}
