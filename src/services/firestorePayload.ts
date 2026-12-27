import {
  clampString,
  FIRESTORE_MAX_LENGTHS,
  isValidFirestoreId,
  isValidFirestoreSlug,
} from '../config/firebaseSchema.ts';
import type { PhoneListing } from '../types/domain.ts';

/**
 * Pure Firestore payload builder & parser synchronized with firebase-blueprint.json.
 * Kept free of Firebase SDK imports so Node unit tests can verify invariants directly.
 */

export interface FirestorePhonePayload {
  id: string;
  slug: string;
  brand: string;
  model: string;
  title: string;
  listingType: PhoneListing['listingType'];
  conditionGrade: PhoneListing['conditionGrade'];
  ramGb: number;
  storageGb: number;
  color: string;
  specs: Record<string, string>;
  battery: PhoneListing['battery'];
  warranty: PhoneListing['warranty'];
  price: PhoneListing['price'];
  countryCode: PhoneListing['countryCode'];
  stockQty: number;
  status: PhoneListing['status'];
  seller: PhoneListing['seller'];
  sellerId: string;
  media: PhoneListing['media'];
  isMockData?: boolean;
}

export function sanitizePhonePayload(
  listing: PhoneListing,
  sellerIdOverride?: string
): FirestorePhonePayload {
  const safeId = isValidFirestoreId(listing.id) ? listing.id : `phone_${Date.now()}`;
  const rawSlug = isValidFirestoreSlug(listing.slug)
    ? listing.slug
    : `${listing.brand}-${listing.model}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, FIRESTORE_MAX_LENGTHS.slug)
        .replace(/^-+|-+$/g, '');
  const safeSlug = isValidFirestoreSlug(rawSlug) ? rawSlug : 'mobix-phone';

  const safeBrand = clampString(listing.brand, FIRESTORE_MAX_LENGTHS.brand) || 'Smartphone';
  const safeModel = clampString(listing.model, FIRESTORE_MAX_LENGTHS.model) || 'Device';
  const rawTitle = clampString(listing.title, FIRESTORE_MAX_LENGTHS.title);
  const safeTitle =
    rawTitle.length >= 3
      ? rawTitle
      : clampString(`${safeBrand} ${safeModel} Smartphone`, FIRESTORE_MAX_LENGTHS.title);
  const safeColor = clampString(listing.color, FIRESTORE_MAX_LENGTHS.color) || 'Standard';

  const safeSpecs: Record<string, string> = {};
  for (const [k, v] of Object.entries(listing.specs).slice(0, 20)) {
    const cleanKey = clampString(k, 40);
    if (cleanKey) {
      safeSpecs[cleanKey] = clampString(String(v ?? ''), 120) || 'TBD';
    }
  }

  const safeMedia = listing.media
    .filter(
      (item) =>
        typeof item.url === 'string' &&
        item.url.trim().length > 0 &&
        !item.url.startsWith('data:') &&
        !item.url.startsWith('blob:')
    )
    .slice(0, FIRESTORE_MAX_LENGTHS.maxMediaItems)
    .map((item, idx) => ({
      id: isValidFirestoreId(item.id) ? item.id : `m_${idx + 1}`,
      phoneId: safeId,
      mediaType: item.mediaType,
      url: clampString(item.url, 512),
      altText: clampString(item.altText || safeTitle, 240) || safeTitle,
      sortOrder: Number.isFinite(item.sortOrder) ? item.sortOrder : idx,
      isPrimary: Boolean(item.isPrimary),
    }));

  const rawSellerId = sellerIdOverride ?? listing.seller.id;
  const safeSellerId = isValidFirestoreId(rawSellerId) ? rawSellerId : safeId;
  const safeRamGb = Number.isFinite(listing.ramGb) ? Math.max(1, Math.min(64, Math.round(listing.ramGb))) : 8;
  const safeStorageGb = Number.isFinite(listing.storageGb)
    ? Math.max(8, Math.min(4096, Math.round(listing.storageGb)))
    : 128;
  const safeStockQty = Number.isFinite(listing.stockQty)
    ? Math.max(0, Math.min(10000, Math.round(listing.stockQty)))
    : 1;
  const safeAmountMinor = Number.isFinite(listing.price.amountMinor)
    ? Math.max(0, Math.min(1_000_000_000, Math.round(listing.price.amountMinor)))
    : 0;
  const safeBatteryHealth =
    typeof listing.battery.healthPct === 'number' && Number.isFinite(listing.battery.healthPct)
      ? Math.max(0, Math.min(100, listing.battery.healthPct))
      : null;

  const payload: FirestorePhonePayload = {
    id: safeId,
    slug: safeSlug,
    brand: safeBrand,
    model: safeModel,
    title: safeTitle,
    listingType: listing.listingType,
    conditionGrade: listing.conditionGrade,
    ramGb: safeRamGb,
    storageGb: safeStorageGb,
    color: safeColor,
    specs: safeSpecs,
    battery: {
      healthPct: safeBatteryHealth,
      source: listing.battery.source,
      verifiedAt: listing.battery.verifiedAt ? clampString(listing.battery.verifiedAt, 40) : null,
    },
    warranty: {
      durationMonths: listing.warranty.durationMonths,
      provider: listing.warranty.provider,
      summary: clampString(listing.warranty.summary, 240) || 'Seller warranty [TBD]',
    },
    price: {
      amountMinor: safeAmountMinor,
      currency: listing.price.currency,
    },
    countryCode: listing.countryCode,
    stockQty: safeStockQty,
    status: listing.status,
    seller: {
      id: safeSellerId,
      displayName: clampString(listing.seller.displayName, 120) || 'Mobix Seller',
      sellerType: listing.seller.sellerType,
      isVerified: Boolean(listing.seller.isVerified),
    },
    sellerId: safeSellerId,
    media: safeMedia,
  };

  if (listing.isMockData !== undefined) {
    payload.isMockData = Boolean(listing.isMockData);
  }

  return payload;
}

export function timestampToIso(value: unknown): string {
  if (typeof value === 'string') return value;
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date(0).toISOString();
}

export function mapDocToPhoneListing(data: Record<string, unknown>): PhoneListing {
  return {
    id: String(data.id),
    slug: String(data.slug),
    brand: String(data.brand),
    model: String(data.model),
    title: String(data.title),
    listingType: data.listingType as PhoneListing['listingType'],
    conditionGrade: data.conditionGrade as PhoneListing['conditionGrade'],
    ramGb: Number(data.ramGb),
    storageGb: Number(data.storageGb),
    color: String(data.color),
    specs: (data.specs as Record<string, string>) ?? {},
    battery: data.battery as PhoneListing['battery'],
    warranty: data.warranty as PhoneListing['warranty'],
    price: data.price as PhoneListing['price'],
    countryCode: data.countryCode as PhoneListing['countryCode'],
    stockQty: Number(data.stockQty),
    status: data.status as PhoneListing['status'],
    seller: data.seller as PhoneListing['seller'],
    media: Array.isArray(data.media) ? (data.media as PhoneListing['media']) : [],
    isMockData: Boolean(data.isMockData),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}
