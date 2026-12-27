import type { DemoListingSeedItem } from '../data/demoCatalogSeed.ts';
import { formatMoney } from '../config/regions.ts';
import type { ConditionGrade, ListingStatus, ListingType, PhoneListing } from '../types/domain.ts';

export type AdminListingSource = 'real' | 'demo';
export type AdminSourceFilter = 'all' | AdminListingSource;
export type AdminListingStatus = ListingStatus | 'inactive';
export type AdminStatusFilter = 'all' | AdminListingStatus;
export type AdminConditionFilter = 'all' | ListingType;
export type AdminListingSort = 'newest' | 'price_asc' | 'price_desc' | 'brand_asc';

export interface AdminListingFilterState {
  query: string;
  source: AdminSourceFilter;
  status: AdminStatusFilter;
  brand: string;
  condition: AdminConditionFilter;
  sort: AdminListingSort;
}

export const DEFAULT_ADMIN_LISTING_FILTERS: AdminListingFilterState = {
  query: '',
  source: 'all',
  status: 'all',
  brand: '',
  condition: 'all',
  sort: 'newest',
};

export interface AdminListingItem {
  key: string;
  id: string;
  source: AdminListingSource;
  brand: string;
  model: string;
  title: string;
  variant: string;
  listingType: ListingType;
  conditionGrade: ConditionGrade;
  status: AdminListingStatus;
  priceInr: number;
  priceLabel: string;
  originalPriceInr: number | null;
  isNegotiable: boolean;
  ramGb: number;
  storageGb: number;
  color: string;
  displaySpec: string;
  processor: string;
  cameraSpec: string;
  batteryCapacityMah: number | null;
  batteryHealthPct: number | null;
  batterySource: PhoneListing['battery']['source'];
  os: string;
  network: string;
  warrantySummary: string;
  stockQty: number;
  sellerName: string;
  sellerType: PhoneListing['seller']['sellerType'];
  sellerVerified: boolean;
  sellerLocation: string;
  deliveryMode: string;
  description: string;
  imageUrl: string;
  imageAlt: string;
  createdAt: string;
  rawReal?: PhoneListing;
  rawDemo?: DemoListingSeedItem;
}

export interface AdminBrandSummary {
  brand: string;
  slug: string;
  count: number;
  pendingCount: number;
  realCount: number;
  demoCount: number;
}

export interface AdminBrandGroup extends AdminBrandSummary {
  items: AdminListingItem[];
}

export function slugifyBrandAnchor(brand: string): string {
  const cleaned = brand
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'other';
}

function getSpecValue(specs: Record<string, string>, keys: readonly string[]): string {
  for (const [k, v] of Object.entries(specs ?? {})) {
    const lk = k.toLowerCase();
    if (keys.some((needle) => lk.includes(needle)) && String(v ?? '').trim()) {
      return String(v).trim();
    }
  }
  return 'Not listed';
}

export function formatAdminStatusLabel(status: AdminListingStatus): string {
  switch (status) {
    case 'pending_review':
      return 'Pending Review';
    case 'available':
      return 'Available';
    case 'inactive':
      return 'Inactive';
    case 'rejected':
      return 'Rejected';
    case 'reserved':
      return 'Reserved';
    case 'sold':
      return 'Sold';
    case 'archived':
      return 'Archived';
    case 'draft':
      return 'Draft';
  }
}

export function formatBatterySourceLabel(source: PhoneListing['battery']['source']): string {
  switch (source) {
    case 'manufacturer_diagnostic':
      return 'Manufacturer diagnostic';
    case 'inspection_partner':
      return 'Inspection partner';
    case 'seller_declared':
      return 'Seller declared';
    default:
      return 'Unverified';
  }
}

/**
 * Combines real `phones` records and separated `demoListings` records into one
 * normalized list for Admin search, filtering, grouping, and inspection while
 * preserving raw source references so mutations still write to the exact collection.
 */
export function normalizeAdminListings(
  realPhones: readonly PhoneListing[],
  demoItems: readonly DemoListingSeedItem[]
): AdminListingItem[] {
  const normalizedReal: AdminListingItem[] = realPhones.map((phone) => {
    const priceInr = Math.round(phone.price.amountMinor / 100);
    const primaryMedia = phone.media.find((m) => m.isPrimary) ?? phone.media[0];
    const specs = phone.specs ?? {};
    return {
      key: `real:${phone.id}`,
      id: phone.id,
      source: 'real',
      brand: phone.brand.trim() || 'Other',
      model: phone.model.trim() || phone.title,
      title: phone.title,
      variant: phone.variant || `${phone.ramGb}GB / ${phone.storageGb}GB`,
      listingType: phone.listingType,
      conditionGrade: phone.conditionGrade,
      status: phone.status,
      priceInr,
      priceLabel: formatMoney(phone.price),
      originalPriceInr:
        phone.originalPriceMinor && phone.originalPriceMinor > 0
          ? Math.round(phone.originalPriceMinor / 100)
          : null,
      isNegotiable: Boolean(phone.isNegotiable),
      ramGb: phone.ramGb,
      storageGb: phone.storageGb,
      color: phone.color || 'Not listed',
      displaySpec: getSpecValue(specs, ['display', 'screen']),
      processor: getSpecValue(specs, ['processor', 'chip', 'soc', 'cpu']),
      cameraSpec: getSpecValue(specs, ['camera', 'rear']),
      batteryCapacityMah: phone.batteryCapacityMah ?? null,
      batteryHealthPct: phone.battery.healthPct,
      batterySource: phone.battery.source,
      os: getSpecValue(specs, ['os', 'operating']),
      network: getSpecValue(specs, ['network', 'connect', '5g', 'sim']),
      warrantySummary: phone.warranty.summary || 'TBD',
      stockQty: phone.stockQty,
      sellerName: phone.seller.displayName,
      sellerType: phone.seller.sellerType,
      sellerVerified: phone.seller.isVerified,
      sellerLocation: phone.location || 'India',
      deliveryMode: phone.deliveryMode || 'Not listed',
      description: phone.description || '',
      imageUrl: primaryMedia?.url ?? '',
      imageAlt: primaryMedia?.altText || phone.title,
      createdAt: phone.createdAt,
      rawReal: phone,
    };
  });

  const normalizedDemo: AdminListingItem[] = demoItems.map((item) => ({
    key: `demo:${item.id}`,
    id: item.id,
    source: 'demo',
    brand: item.brand.trim() || 'Other',
    model: item.model.trim() || item.title,
    title: item.title,
    variant: item.variant || `${item.ramGb}GB / ${item.storageGb}GB`,
    listingType: item.listingType,
    conditionGrade: item.conditionGrade,
    status: item.isActive ? 'available' : 'inactive',
    priceInr: item.priceInr,
    priceLabel: `₹${item.priceInr.toLocaleString('en-IN')}`,
    originalPriceInr: item.originalPriceInr ?? null,
    isNegotiable: Boolean(item.isNegotiable),
    ramGb: item.ramGb,
    storageGb: item.storageGb,
    color: item.color || 'Not listed',
    displaySpec: item.displaySpec || 'Not listed',
    processor: item.processor || 'Not listed',
    cameraSpec: item.cameraSpec || 'Not listed',
    batteryCapacityMah: item.batteryCapacityMah ?? null,
    batteryHealthPct: item.batteryHealthPct,
    batterySource: item.batterySource,
    os: item.os || 'Not listed',
    network: item.network || 'Not listed',
    warrantySummary: 'DEMO (Showcase)',
    stockQty: item.stockQty,
    sellerName: item.sellerName,
    sellerType: item.sellerType,
    sellerVerified: false,
    sellerLocation: item.sellerLocation || 'India',
    deliveryMode: item.deliveryMode || 'both',
    description: item.description || '',
    imageUrl: item.imageUrl || '',
    imageAlt: item.imageAlt || item.title,
    createdAt: item.createdAt,
    rawDemo: item,
  }));

  return [...normalizedReal, ...normalizedDemo];
}

export function extractAdminBrands(items: readonly AdminListingItem[]): AdminBrandSummary[] {
  const map = new Map<string, AdminBrandSummary>();
  for (const item of items) {
    const existing = map.get(item.brand);
    if (existing) {
      existing.count += 1;
      if (item.status === 'pending_review') existing.pendingCount += 1;
      if (item.source === 'real') existing.realCount += 1;
      else existing.demoCount += 1;
    } else {
      map.set(item.brand, {
        brand: item.brand,
        slug: slugifyBrandAnchor(item.brand),
        count: 1,
        pendingCount: item.status === 'pending_review' ? 1 : 0,
        realCount: item.source === 'real' ? 1 : 0,
        demoCount: item.source === 'demo' ? 1 : 0,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => a.brand.localeCompare(b.brand));
}

export function filterAndSortAdminListings(
  items: readonly AdminListingItem[],
  filter: AdminListingFilterState
): AdminListingItem[] {
  const needle = filter.query.trim().toLowerCase();

  const filtered = items.filter((item) => {
    if (filter.source !== 'all' && item.source !== filter.source) return false;
    if (filter.status !== 'all' && item.status !== filter.status) return false;
    if (filter.brand && item.brand.toLowerCase() !== filter.brand.toLowerCase()) return false;
    if (filter.condition !== 'all' && item.listingType !== filter.condition) return false;

    if (needle) {
      const haystack = [
        item.title,
        item.brand,
        item.model,
        item.variant,
        item.sellerName,
        item.sellerLocation,
        item.color,
        item.processor,
        item.id,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(needle)) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filter.sort) {
      case 'price_asc':
        return a.priceInr - b.priceInr || a.title.localeCompare(b.title);
      case 'price_desc':
        return b.priceInr - a.priceInr || a.title.localeCompare(b.title);
      case 'brand_asc':
        return a.brand.localeCompare(b.brand) || a.title.localeCompare(b.title);
      case 'newest':
      default: {
        // Put pending real seller reviews near top when equal/recent, otherwise newest first
        const cmp = b.createdAt.localeCompare(a.createdAt);
        if (cmp !== 0) return cmp;
        return a.title.localeCompare(b.title);
      }
    }
  });

  return sorted;
}

export function groupAdminListingsByBrand(items: readonly AdminListingItem[]): AdminBrandGroup[] {
  const map = new Map<string, AdminBrandGroup>();
  for (const item of items) {
    let group = map.get(item.brand);
    if (!group) {
      group = {
        brand: item.brand,
        slug: slugifyBrandAnchor(item.brand),
        count: 0,
        pendingCount: 0,
        realCount: 0,
        demoCount: 0,
        items: [],
      };
      map.set(item.brand, group);
    }
    group.count += 1;
    if (item.status === 'pending_review') group.pendingCount += 1;
    if (item.source === 'real') group.realCount += 1;
    else group.demoCount += 1;
    group.items.push(item);
  }
  return Array.from(map.values()).sort((a, b) => a.brand.localeCompare(b.brand));
}
