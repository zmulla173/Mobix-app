import assert from 'node:assert/strict';
import test from 'node:test';
import { DEMO_CATALOG_SEED } from '../../src/data/demoCatalogSeed.ts';
import {
  DEFAULT_ADMIN_LISTING_FILTERS,
  extractAdminBrands,
  filterAndSortAdminListings,
  formatAdminStatusLabel,
  formatBatterySourceLabel,
  groupAdminListingsByBrand,
  normalizeAdminListings,
} from '../../src/lib/adminListings.ts';
import type { PhoneListing } from '../../src/types/domain.ts';

function makeRealPhone(overrides: Partial<PhoneListing>): PhoneListing {
  return {
    id: 'real_1',
    slug: 'apple-iphone-15-real-1',
    title: 'Apple iPhone 15 128GB Blue',
    brand: 'Apple',
    model: 'iPhone 15',
    variant: '8GB / 128GB',
    listingType: 'used',
    conditionGrade: 'excellent',
    ramGb: 8,
    storageGb: 128,
    color: 'Blue',
    specs: { display: '6.1" OLED', processor: 'A16 Bionic', camera: '48MP Dual' },
    battery: { healthPct: 91, source: 'inspection_partner', verifiedAt: '2026-12-01T00:00:00Z' },
    warranty: { durationMonths: 6, provider: 'seller', summary: '6 months seller warranty' },
    price: { amountMinor: 5200000, currency: 'INR' },
    countryCode: 'IN',
    stockQty: 1,
    status: 'pending_review',
    seller: { id: 'sel_1', displayName: 'Aarav Electronics', sellerType: 'business', isVerified: true },
    media: [],
    location: 'Pune',
    isMockData: false,
    createdAt: '2026-12-20T10:00:00Z',
    updatedAt: '2026-12-20T10:00:00Z',
    ...overrides,
  };
}

test('T18-01: normalizeAdminListings merges real and demo records cleanly while preserving source badges', () => {
  const realPhones: PhoneListing[] = [
    makeRealPhone({ id: 'real_apple', brand: 'Apple', status: 'pending_review' }),
    makeRealPhone({
      id: 'real_samsung',
      title: 'Samsung Galaxy S23 Refurbished',
      brand: 'Samsung',
      model: 'Galaxy S23',
      listingType: 'refurbished',
      status: 'available',
      price: { amountMinor: 4100000, currency: 'INR' },
      seller: { id: 'sel_2', displayName: 'Neha Traders', sellerType: 'individual', isVerified: false },
      location: 'Bengaluru',
      createdAt: '2026-12-19T10:00:00Z',
    }),
  ];

  const demoSubset = [
    { ...DEMO_CATALOG_SEED[0], isActive: true },
    { ...DEMO_CATALOG_SEED[1], isActive: false },
  ];

  const normalized = normalizeAdminListings(realPhones, demoSubset);
  assert.equal(normalized.length, 4);
  assert.equal(normalized[0].source, 'real');
  assert.equal(normalized[0].status, 'pending_review');
  assert.equal(normalized[0].priceInr, 52000);
  assert.equal(normalized[2].source, 'demo');
  assert.equal(normalized[2].status, 'available');
  assert.equal(normalized[3].source, 'demo');
  assert.equal(normalized[3].status, 'inactive');

  assert.equal(formatAdminStatusLabel('pending_review'), 'Pending Review');
  assert.equal(formatBatterySourceLabel('inspection_partner'), 'Inspection partner');
});

test('T18-02: filterAndSortAdminListings filters by source, status, brand, condition, search query, and sort order', () => {
  const items = normalizeAdminListings(
    [
      makeRealPhone({ id: 'r1', brand: 'Apple', listingType: 'used', status: 'pending_review', price: { amountMinor: 5200000, currency: 'INR' } }),
      makeRealPhone({ id: 'r2', title: 'Samsung Galaxy S24 Ultra', brand: 'Samsung', model: 'Galaxy S24 Ultra', listingType: 'new', status: 'available', price: { amountMinor: 9800000, currency: 'INR' }, location: 'Delhi' }),
    ],
    DEMO_CATALOG_SEED.slice(0, 4)
  );

  const realOnly = filterAndSortAdminListings(items, { ...DEFAULT_ADMIN_LISTING_FILTERS, source: 'real' });
  assert.equal(realOnly.length, 2);
  assert.ok(realOnly.every((i) => i.source === 'real'));

  const pendingOnly = filterAndSortAdminListings(items, { ...DEFAULT_ADMIN_LISTING_FILTERS, status: 'pending_review' });
  assert.equal(pendingOnly.length, 1);
  assert.equal(pendingOnly[0].id, 'r1');

  const refurbOnly = filterAndSortAdminListings(items, { ...DEFAULT_ADMIN_LISTING_FILTERS, condition: 'refurbished' });
  assert.ok(refurbOnly.length >= 1);
  assert.ok(refurbOnly.every((i) => i.listingType === 'refurbished'));

  const delhiSearch = filterAndSortAdminListings(items, { ...DEFAULT_ADMIN_LISTING_FILTERS, query: 'delhi' });
  assert.ok(delhiSearch.some((i) => i.id === 'r2'));

  const priceAsc = filterAndSortAdminListings(items, { ...DEFAULT_ADMIN_LISTING_FILTERS, sort: 'price_asc' });
  for (let i = 1; i < priceAsc.length; i++) {
    assert.ok(priceAsc[i].priceInr >= priceAsc[i - 1].priceInr);
  }
});

test('T18-03: groupAdminListingsByBrand & extractAdminBrands compute accurate brand sections, counts, and pending counts', () => {
  const items = normalizeAdminListings(
    [
      makeRealPhone({ id: 'r_apple', brand: 'Apple', status: 'pending_review' }),
      makeRealPhone({ id: 'r_oneplus', brand: 'OnePlus', model: '12R', title: 'OnePlus 12R 5G', status: 'available' }),
    ],
    DEMO_CATALOG_SEED
  );

  const brands = extractAdminBrands(items);
  assert.ok(brands.length >= 9);
  const appleSummary = brands.find((b) => b.brand === 'Apple');
  assert.ok(appleSummary);
  assert.equal(appleSummary!.pendingCount, 1);
  assert.equal(appleSummary!.realCount, 1);
  assert.ok(appleSummary!.demoCount >= 1);

  const groups = groupAdminListingsByBrand(items);
  assert.equal(groups.length, brands.length);
  for (let i = 1; i < groups.length; i++) {
    assert.ok(groups[i].brand.localeCompare(groups[i - 1].brand) >= 0);
  }
  const appleGroup = groups.find((g) => g.brand === 'Apple');
  assert.ok(appleGroup);
  assert.equal(appleGroup!.items.length, appleGroup!.count);
});
