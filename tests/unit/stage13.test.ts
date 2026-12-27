import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import {
  FIRESTORE_MAX_LENGTHS,
  isValidFirestoreId,
  isValidFirestoreSlug,
} from '../../src/config/firebaseSchema.ts';
import { MOCK_PHONES } from '../../src/data/mockCatalog.ts';
import { sanitizePhonePayload, timestampToIso } from '../../src/services/firestorePayload.ts';

test('T13-01: firebase-blueprint.json covers all Mobix collections and excludes PCI secrets', () => {
  const raw = fs.readFileSync(path.resolve('firebase-blueprint.json'), 'utf8');
  const blueprint = JSON.parse(raw) as {
    entities: Record<string, { title: string; type: string; properties: Record<string, unknown> }>;
    firestore: Record<string, { schema: { $ref: string }; description: string }>;
  };

  const requiredPaths = [
    '/phones/{phoneId}',
    '/banners/{bannerId}',
    '/users/{userId}',
    '/users/{userId}/wishlist/{phoneId}',
    '/users/{userId}/cart/{phoneId}',
    '/orders/{orderId}',
    '/payments/{paymentId}',
    '/sellRequests/{requestId}',
    '/exchanges/{exchangeId}',
    '/returns/{returnId}',
    '/reviews/{reviewId}',
    '/supportTickets/{ticketId}',
    '/admins/{uid}',
    '/settings/{settingId}',
    '/auditLogs/{logId}',
  ];

  for (const collectionPath of requiredPaths) {
    assert.ok(blueprint.firestore[collectionPath], `Missing blueprint path ${collectionPath}`);
    const refName = blueprint.firestore[collectionPath].schema.$ref.replace('#/entities/', '');
    assert.ok(blueprint.entities[refName], `Missing entity ${refName} for ${collectionPath}`);
  }

  for (const forbidden of ['cardNumber', 'cvv', 'expiry', 'upiPin', 'otp', 'password']) {
    assert.equal(raw.includes(`"${forbidden}"`), false, `Blueprint must not include ${forbidden}`);
  }
});

test('T13-02: firestore.rules enforces Eight Pillars & Red Team audit invariants', () => {
  const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');

  assert.match(rules, /^rules_version = '2';/);
  assert.match(rules, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);

  // Bootstrapped admin must require email_verified == true.
  assert.match(
    rules,
    /function isBootstrappedAdmin\(\) \{[\s\S]*isVerifiedUser\(\)[\s\S]*zmulla173@gmail\.com/
  );
  assert.match(
    rules,
    /function isVerifiedUser\(\) \{[\s\S]*request\.auth\.token\.email_verified == true;/
  );

  // Every blueprint collection must have a dedicated match block.
  const collectionNames = [
    'phones',
    'banners',
    'users',
    'wishlist',
    'cart',
    'orders',
    'payments',
    'sellRequests',
    'exchanges',
    'returns',
    'reviews',
    'supportTickets',
    'admins',
    'settings',
    'auditLogs',
  ];
  for (const name of collectionNames) {
    assert.match(rules, new RegExp(`match /${name}/\\{`), `Missing match block for ${name}`);
  }

  // Zero blanket authenticated reads or lists.
  assert.doesNotMatch(rules, /allow\s+(read|get|list)\s*:\s*if\s+isSignedIn\(\)\s*;/);

  // Strict timestamp & diff integrity.
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);

  // Email leakage prevented in reviews & client creates locked on orders/payments.
  assert.match(rules, /!\(data\.authorLabel\.matches\('\.\*@\.\*'\)\)/);
  assert.match(rules, /match \/orders\/\{orderId\}[\s\S]*allow create: if false;/);
  assert.match(rules, /match \/payments\/\{paymentId\}[\s\S]*allow create: if false;/);

  // Audit logs immutable & no draft rules file left behind.
  assert.match(rules, /match \/auditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);
  assert.equal(fs.existsSync(path.resolve('DRAFT_firestore.rules')), false);
});

test('T13-03: Payload sanitizer & validation constants stay synchronized with blueprint', () => {
  assert.equal(isValidFirestoreId('mock_phone_01'), true);
  assert.equal(isValidFirestoreId('../evil'), false);
  assert.equal(isValidFirestoreId('a'.repeat(FIRESTORE_MAX_LENGTHS.id + 1)), false);

  assert.equal(isValidFirestoreSlug('apple-iphone-15-pro-256'), true);
  assert.equal(isValidFirestoreSlug('Invalid Slug!'), false);

  const sample = {
    ...MOCK_PHONES[0],
    title: 'X'.repeat(300),
    media: [
      {
        id: 'bad_base64',
        phoneId: MOCK_PHONES[0].id,
        mediaType: 'photo' as const,
        url: 'data:image/png;base64,iVBORw0KGgo=',
        altText: 'should be stripped',
        sortOrder: 0,
        isPrimary: true,
      },
      ...MOCK_PHONES[0].media,
    ],
  };

  const sanitized = sanitizePhonePayload(sample, 'owner_uid_1');
  assert.equal(sanitized.title.length, FIRESTORE_MAX_LENGTHS.title);
  assert.equal(sanitized.sellerId, 'owner_uid_1');
  assert.equal(sanitized.media.some((m) => m.url.startsWith('data:')), false);
  assert.equal(sanitized.media.length, 1);

  const edgeSanitized = sanitizePhonePayload(
    {
      ...MOCK_PHONES[0],
      slug: `${'a'.repeat(158)}-${'b'.repeat(20)}`,
      title: 'A1',
      battery: { healthPct: Number.NaN, source: 'unverified', verifiedAt: null },
      seller: { ...MOCK_PHONES[0].seller, displayName: '   ' },
      media: [
        {
          id: 'm_blob',
          phoneId: MOCK_PHONES[0].id,
          mediaType: 'photo',
          url: 'blob:https://mobix.example/123',
          altText: 'local preview',
          sortOrder: 0,
          isPrimary: true,
        },
      ],
    },
    'owner_uid_1'
  );
  assert.ok(isValidFirestoreSlug(edgeSanitized.slug));
  assert.ok(edgeSanitized.title.length >= 3);
  assert.equal(edgeSanitized.battery.healthPct, null);
  assert.equal(edgeSanitized.seller.displayName, 'Mobix Seller');
  assert.equal(edgeSanitized.media.length, 0);

  assert.equal(timestampToIso('2026-12-23T00:00:00Z'), '2026-12-23T00:00:00Z');
  assert.equal(
    timestampToIso({ toDate: () => new Date('2026-12-23T01:02:03.000Z') }),
    '2026-12-23T01:02:03.000Z'
  );
});

test('T13-04: Client Firebase SDK passes explicit firestoreDatabaseId and avoids Admin SDK', () => {
  const config = JSON.parse(fs.readFileSync(path.resolve('firebase-applet-config.json'), 'utf8')) as {
    projectId: string;
    firestoreDatabaseId: string;
  };
  assert.ok(config.projectId.length > 0);
  assert.ok(config.firestoreDatabaseId.length > 0);

  const firebaseLib = fs.readFileSync(path.resolve('src/lib/firebase.ts'), 'utf8');
  assert.match(firebaseLib, /getFirestore\(app,\s*firebaseConfig\.firestoreDatabaseId\)/);
  assert.match(firebaseLib, /getDocFromServer\(doc\(db,\s*'test',\s*'connection'\)\)/);
  assert.match(firebaseLib, /export function handleFirestoreError/);
  assert.doesNotMatch(firebaseLib, /firebase-admin/);

  const repoSrc = fs.readFileSync(path.resolve('src/services/firestorePhoneRepository.ts'), 'utf8');
  assert.match(repoSrc, /limit\(DEFAULT_QUERY_LIMIT\)/);
  assert.match(repoSrc, /handleFirestoreError/);
  assert.doesNotMatch(repoSrc, /firebase-admin/);

  const providerSrc = fs.readFileSync(path.resolve('src/components/auth/FirebaseProvider.tsx'), 'utf8');
  assert.match(providerSrc, /signInWithPopup/);
  assert.match(providerSrc, /sendEmailVerification/);
  assert.match(providerSrc, /getIdToken\(true\)/);
  assert.doesNotMatch(providerSrc, /signInAnonymously/);
});
