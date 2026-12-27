import assert from 'node:assert/strict';
import test from 'node:test';
import {
  contrastRatio,
  isAnimationAllowedForSlot,
  MIN_TOUCH_TARGET_PX,
  shouldShowOpeningIntro,
} from '../../src/config/a11y.ts';
import { BRAND } from '../../src/config/brand.ts';
import { getNavItem, NAV_ITEMS } from '../../src/config/navigation.ts';
import {
  ALLOWED_ROUTES_BY_ROLE,
  TOP_NAV_CONFIG_BY_ROLE,
  type EffectiveRole,
} from '../../src/config/routeAccess.ts';

test('T2-01: navigation has unique IDs/paths and explicitly excludes Deals page', () => {
  const ids = new Set(NAV_ITEMS.map((item) => item.id));
  const paths = new Set(NAV_ITEMS.map((item) => item.path));
  assert.equal(ids.size, NAV_ITEMS.length, 'Nav IDs must be unique');
  assert.equal(paths.size, NAV_ITEMS.length, 'Nav paths must be unique');

  for (const item of NAV_ITEMS) {
    assert.doesNotMatch(item.label, /deals/i, 'Deals page must not exist');
    assert.doesNotMatch(item.path, /deals/i, 'Deals route must not exist');
  }

  assert.equal(getNavItem('home').path, '/');
  assert.equal(getNavItem('sell').path, '/sell');
});

test('T2-02: Mobix color combinations pass WCAG 2.2 AA (>= 4.5:1) text contrast', () => {
  assert.ok(contrastRatio(BRAND.colors.white, BRAND.colors.black) >= 4.5);
  assert.ok(contrastRatio(BRAND.colors.black, BRAND.colors.white) >= 4.5);
  assert.ok(
    contrastRatio(BRAND.colors.white, BRAND.colors.red) >= 4.5,
    'White text on #DC2626 must meet 4.5:1 AA contrast'
  );
});

test('T2-03: minimum touch target meets 48px guideline', () => {
  assert.ok(MIN_TOUCH_TARGET_PX >= 48);
});

test('T2-04: phone-image and battery-info slots never allow animation', () => {
  assert.equal(isAnimationAllowedForSlot('phone-image', false), false);
  assert.equal(isAnimationAllowedForSlot('phone-image', true), false);
  assert.equal(isAnimationAllowedForSlot('battery-info', false), false);
  assert.equal(isAnimationAllowedForSlot('battery-info', true), false);
  assert.equal(isAnimationAllowedForSlot('opening-intro', false), true);
  assert.equal(isAnimationAllowedForSlot('opening-intro', true), false);
  assert.equal(isAnimationAllowedForSlot('ui-feedback', true), false);
});

test('T2-05: opening intro plays once per session and skips on reduced motion', () => {
  assert.equal(shouldShowOpeningIntro(null, false), true);
  assert.equal(shouldShowOpeningIntro('1', false), false);
  assert.equal(shouldShowOpeningIntro(null, true), false);
  assert.equal(shouldShowOpeningIntro('1', true), false);
});

test('T2-06: role-based top navbar links respect ALLOWED_ROUTES_BY_ROLE and strict separation', () => {
  const roles = Object.keys(TOP_NAV_CONFIG_BY_ROLE) as EffectiveRole[];
  for (const role of roles) {
    const cfg = TOP_NAV_CONFIG_BY_ROLE[role];
    const allowed = ALLOWED_ROUTES_BY_ROLE[role];
    assert.ok(cfg.primary.length >= 4 && cfg.primary.length <= 5, `${role} primary count out of range`);

    const seen = new Set<string>();
    for (const id of [...cfg.primary, ...cfg.more]) {
      assert.ok(allowed.has(id), `${role} top navbar contains disallowed route: ${id}`);
      assert.ok(!seen.has(id), `${role} top navbar contains duplicate route: ${id}`);
      seen.add(id);
    }

    const expectsShopping = role === 'guest' || role === 'buyer';
    assert.equal(cfg.showShoppingUtilities, expectsShopping);
  }
});
