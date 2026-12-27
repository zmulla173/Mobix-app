import assert from 'node:assert/strict';
import test from 'node:test';
import { BRAND } from '../../src/config/brand.ts';
import { POLICIES_TBD } from '../../src/config/policies.ts';
import { COUNTRIES, DEFAULT_COUNTRY_CODE, formatMoney } from '../../src/config/regions.ts';
import {
  findForbiddenPaymentFields,
  isPathAllowedForKnowledgeIndex,
} from '../../src/config/security.ts';
import {
  hasPermission,
  isSellerRole,
  isStaffRole,
  UserRole,
} from '../../src/types/roles.ts';

test('T1-01: role & permission matrix covers 9+1 roles with least privilege', () => {
  const allRoles = Object.values(UserRole);
  assert.equal(allRoles.length, 10, 'Expected 9 Mobix roles + optional developer role');

  // Guest can only browse public catalogue
  assert.equal(hasPermission(UserRole.GUEST, 'catalog:read'), true);
  assert.equal(hasPermission(UserRole.GUEST, 'order:create_own'), false);
  assert.equal(hasPermission(UserRole.GUEST, 'catalog:write_any'), false);
  assert.equal(hasPermission(UserRole.GUEST, 'knowledge:manage'), false);

  // Buyer cannot moderate or access admin reports
  assert.equal(hasPermission(UserRole.BUYER, 'order:create_own'), true);
  assert.equal(hasPermission(UserRole.BUYER, 'catalog:moderate'), false);
  assert.equal(hasPermission(UserRole.BUYER, 'report:read_sales'), false);

  // Sellers can write own listings, not arbitrary listings
  assert.equal(isSellerRole(UserRole.INDIVIDUAL_SELLER), true);
  assert.equal(isSellerRole(UserRole.BUSINESS_SELLER), true);
  assert.equal(hasPermission(UserRole.BUSINESS_SELLER, 'catalog:write_own'), true);
  assert.equal(hasPermission(UserRole.BUSINESS_SELLER, 'catalog:write_any'), false);

  // Inspection partner scoped strictly to inspections + read
  assert.equal(hasPermission(UserRole.INSPECTION_PARTNER, 'exchange:inspect_assigned'), true);
  assert.equal(hasPermission(UserRole.INSPECTION_PARTNER, 'order:manage_any'), false);

  // Admin vs Super Admin separation
  assert.equal(hasPermission(UserRole.ADMIN, 'knowledge:manage'), true);
  assert.equal(hasPermission(UserRole.ADMIN, 'roles:manage'), false);
  assert.equal(hasPermission(UserRole.SUPER_ADMIN, 'roles:manage'), true);

  // Developer isolated to maintenance access only
  assert.equal(hasPermission(UserRole.DEVELOPER, 'maintenance:access_own'), true);
  assert.equal(hasPermission(UserRole.DEVELOPER, 'order:read_any'), false);
  assert.equal(hasPermission(UserRole.DEVELOPER, 'catalog:read'), false);

  assert.equal(isStaffRole(UserRole.MODERATOR), true);
  assert.equal(isStaffRole(UserRole.BUYER), false);
});

test('T1-02: brand and zero-animation invariants match Master Prompt', () => {
  assert.equal(`${BRAND.prefix}${BRAND.accentLetter}`, 'Mobix');
  assert.equal(BRAND.accentLetter, 'x');
  assert.equal(BRAND.colors.black, '#000000');
  assert.equal(BRAND.colors.red, '#DC2626');
  assert.equal(BRAND.colors.white, '#FFFFFF');
  assert.equal(BRAND.layout.dealsPageEnabled, false);
  assert.equal(BRAND.motion.openingAnimationSkippable, true);
  assert.equal(BRAND.motion.animatePhoneImages, false);
  assert.equal(BRAND.motion.animateBatteryInfo, false);
});

test('T1-03: multi-country defaults to India (INR) and formats minor units', () => {
  assert.equal(DEFAULT_COUNTRY_CODE, 'IN');
  assert.equal(COUNTRIES.IN.currency, 'INR');
  assert.equal(COUNTRIES.IN.isLaunched, true);
  assert.equal(COUNTRIES.US.isLaunched, false);

  const formatted = formatMoney({ amountMinor: 4999900, currency: 'INR' });
  assert.match(formatted, /49,999/);
  assert.match(formatted, /₹/);
});

test('T1-04: unconfirmed policies remain explicitly marked TBD with null values', () => {
  const entries = Object.values(POLICIES_TBD);
  assert.ok(entries.length >= 10);
  for (const policy of entries) {
    assert.equal(policy.status, 'TBD');
    assert.equal(policy.value, null, `Policy ${policy.referenceId} must not invent a value`);
    assert.match(policy.label, /TBD/);
  }
});

test('T1-05: knowledge ingestion guard allows only approved public docs', () => {
  assert.equal(isPathAllowedForKnowledgeIndex('knowledge/approved/returns-faq.md'), true);
  assert.equal(isPathAllowedForKnowledgeIndex('knowledge/approved/buying-guide.txt'), true);

  // Blocked internal files & path traversal
  assert.equal(isPathAllowedForKnowledgeIndex('docs/architecture.md'), false);
  assert.equal(isPathAllowedForKnowledgeIndex('docs/openapi.yaml'), false);
  assert.equal(isPathAllowedForKnowledgeIndex('knowledge/approved/../docs/architecture.md'), false);
  assert.equal(isPathAllowedForKnowledgeIndex('knowledge/approved/secret.json'), false);
  assert.equal(isPathAllowedForKnowledgeIndex('server/config/env.ts'), false);
  assert.equal(isPathAllowedForKnowledgeIndex('.env.example'), false);
  assert.equal(isPathAllowedForKnowledgeIndex(''), false);
});

test('T1-06: payment payload guard detects forbidden card/CVV/OTP fields', () => {
  const cleanPayload = {
    orderId: 'ord_123',
    method: 'upi',
    amountMinor: 1500000,
    gatewayOrderRef: 'order_test_001',
  };
  assert.deepEqual(findForbiddenPaymentFields(cleanPayload), []);

  const unsafePayload = {
    orderId: 'ord_123',
    card: {
      cardNumber: '4111111111111111',
      cvv: '123',
      nested: { otp: '000000' },
    },
  };
  const hits = findForbiddenPaymentFields(unsafePayload);
  assert.ok(hits.includes('card.cardNumber'));
  assert.ok(hits.includes('card.cvv'));
  assert.ok(hits.includes('card.nested.otp'));
});
