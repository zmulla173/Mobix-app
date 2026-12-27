import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { HERO_BANNER_IMAGE, MOCK_PHONES } from '../../src/data/mockCatalog.ts';
import {
  addRecentlyViewedId,
  MAX_COMPARE_ITEMS,
  toggleCompareId,
  toggleIdInList,
} from '../../src/hooks/useMarketplaceState.ts';
import {
  buildSearchSuggestions,
  filterAndSortPhones,
  MockPhoneRepository,
} from '../../src/services/mockPhoneRepository.ts';

test('T3-01: all Stage 3 mock listings are clearly labelled and use safe local assets', () => {
  assert.ok(MOCK_PHONES.length >= 8);
  assert.ok(HERO_BANNER_IMAGE.startsWith('/src/assets/images/'));

  for (const phone of MOCK_PHONES) {
    assert.equal(phone.isMockData, true, `${phone.id} must be flagged isMockData`);
    assert.equal(phone.price.currency, 'INR');
    assert.ok(Number.isInteger(phone.price.amountMinor) && phone.price.amountMinor > 0);
    assert.ok(phone.media.length > 0);
    for (const media of phone.media) {
      assert.doesNotMatch(media.url, /unsplash|picsum|placeholder\.com/i);
    }
  }
});

test('T3-02: filtering by brand, listing type, condition, storage, and price cap works', () => {
  const apple = filterAndSortPhones(MOCK_PHONES, { brand: 'Apple' });
  assert.ok(apple.length >= 2);
  assert.ok(apple.every((p) => p.brand === 'Apple'));

  const refurbished = filterAndSortPhones(MOCK_PHONES, { listingType: 'refurbished' });
  assert.ok(refurbished.length >= 2);
  assert.ok(refurbished.every((p) => p.listingType === 'refurbished'));

  const under40k = filterAndSortPhones(MOCK_PHONES, { maxPriceMinor: 4000000 });
  assert.ok(under40k.length >= 1);
  assert.ok(under40k.every((p) => p.price.amountMinor <= 4000000));

  const storage512 = filterAndSortPhones(MOCK_PHONES, { storageGb: 512 });
  assert.equal(storage512.length, 1);
  assert.equal(storage512[0].storageGb, 512);

  const keyword = filterAndSortPhones(MOCK_PHONES, { q: 'tensor' });
  assert.equal(keyword.length, 1);
  assert.equal(keyword[0].brand, 'Google');
});

test('T3-03: sorting by price ascending and descending preserves exact ordering', () => {
  const asc = filterAndSortPhones(MOCK_PHONES, { sort: 'price_asc' });
  for (let i = 1; i < asc.length; i += 1) {
    assert.ok(asc[i].price.amountMinor >= asc[i - 1].price.amountMinor);
  }

  const desc = filterAndSortPhones(MOCK_PHONES, { sort: 'price_desc' });
  for (let i = 1; i < desc.length; i += 1) {
    assert.ok(desc[i].price.amountMinor <= desc[i - 1].price.amountMinor);
  }
});

test('T3-04: search suggestions return deduplicated matches and respect limit', () => {
  const suggestions = buildSearchSuggestions(MOCK_PHONES, 'iphone', 4);
  assert.ok(suggestions.length > 0 && suggestions.length <= 4);
  assert.equal(new Set(suggestions).size, suggestions.length);
  assert.deepEqual(buildSearchSuggestions(MOCK_PHONES, '   '), []);
});

test('T3-05: wishlist toggle, compare cap (4), and recently viewed dedupe work', () => {
  assert.deepEqual(toggleIdInList([], 'p1'), ['p1']);
  assert.deepEqual(toggleIdInList(['p1', 'p2'], 'p1'), ['p2']);

  let compare: string[] = [];
  for (let i = 1; i <= MAX_COMPARE_ITEMS; i += 1) {
    const res = toggleCompareId(compare, `p${i}`);
    assert.equal(res.limitReached, false);
    compare = res.next;
  }
  const overLimit = toggleCompareId(compare, 'p5');
  assert.equal(overLimit.limitReached, true);
  assert.equal(overLimit.next.length, MAX_COMPARE_ITEMS);

  const recent = addRecentlyViewedId(['p1', 'p2', 'p3'], 'p2', 3);
  assert.deepEqual(recent, ['p2', 'p1', 'p3']);
});

test('T3-06: MockPhoneRepository implements list, getById, getBySlug, and suggestions', async () => {
  const repo = new MockPhoneRepository();
  const page = await repo.list({ page: 1, pageSize: 4 });
  assert.equal(page.items.length, 4);
  assert.equal(page.isMockData, true);
  assert.equal((await repo.getById(MOCK_PHONES[0].id))?.slug, MOCK_PHONES[0].slug);
  assert.equal((await repo.getBySlug(MOCK_PHONES[0].slug))?.id, MOCK_PHONES[0].id);
  assert.ok((await repo.getSuggestions('pixel')).length > 0);
});

test('T3-07: PhoneImage and BatteryReadout contain zero animation or transition classes', () => {
  const root = process.cwd();
  const phoneImageSrc = fs.readFileSync(
    path.join(root, 'src/components/phones/PhoneImage.tsx'),
    'utf8'
  );
  const batterySrc = fs.readFileSync(
    path.join(root, 'src/components/phones/BatteryReadout.tsx'),
    'utf8'
  );

  // Inspect JSX className lines only (comments naturally mention "animation").
  const forbidden = /\b(animate-[a-z-]+|transition[a-z-]*|hover:scale[a-z0-9-]*|duration-\d+|keyframes)\b/;
  const codeOnly = (src: string) =>
    src
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');

  assert.doesNotMatch(codeOnly(phoneImageSrc), forbidden, 'PhoneImage must not animate');
  assert.doesNotMatch(codeOnly(batterySrc), forbidden, 'BatteryReadout must not animate');
});
