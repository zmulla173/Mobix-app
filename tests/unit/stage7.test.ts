import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../../server/app.ts';
import { auditStore } from '../../server/modules/audit/audit.store.ts';
import { authStore } from '../../server/modules/auth/auth.store.ts';
import { catalogStore } from '../../server/modules/catalog/catalog.store.ts';
import { UserRole } from '../../src/types/roles.ts';

async function withServer(run: (baseUrl: string) => Promise<void>): Promise<void> {
  authStore.clear();
  auditStore.clear();
  catalogStore.reset();
  const server = http.createServer(createApp());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Could not bind server');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    await run(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
}

async function loginAs(
  baseUrl: string,
  fullName: string,
  email: string,
  role: UserRole
): Promise<{ userId: string; token: string }> {
  const user = authStore.createUser({
    fullName,
    email,
    password: 'StrongPassword123',
    role,
    consentAt: new Date().toISOString(),
  });
  const res = await fetch(`${baseUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password: 'StrongPassword123' }),
  });
  const data = (await res.json()) as { token: string };
  return { userId: user.id, token: data.token };
}

test('T7-01: public catalog filters, sorting, pagination, suggestions, and banners work', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/phones?brand=Apple&sort=price_asc&pageSize=5`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { items: Array<{ brand: string; price: { amountMinor: number } }>; total: number };
    assert.ok(body.total >= 2);
    assert.ok(body.items.every((p) => p.brand === 'Apple'));
    assert.ok(body.items[0].price.amountMinor <= body.items[1].price.amountMinor);

    const suggRes = await fetch(`${baseUrl}/api/v1/phones/suggestions?q=pixel`);
    assert.equal(suggRes.status, 200);
    const sugg = (await suggRes.json()) as { suggestions: string[] };
    assert.ok(sugg.suggestions.length > 0);

    const banRes = await fetch(`${baseUrl}/api/v1/banners`);
    assert.equal(banRes.status, 200);
  });
});

test('T7-02: seller listings stay pending_review until approved and cross-seller edits are blocked', async () => {
  await withServer(async (baseUrl) => {
    const sellerA = await loginAs(baseUrl, 'Seller A', 'sa@example.com', UserRole.INDIVIDUAL_SELLER);
    const sellerB = await loginAs(baseUrl, 'Seller B', 'sb@example.com', UserRole.INDIVIDUAL_SELLER);
    const mod = await loginAs(baseUrl, 'Mod', 'mod@example.com', UserRole.MODERATOR);

    // Seller tries to force publishImmediately — server MUST ignore and keep pending_review.
    const createRes = await fetch(`${baseUrl}/api/v1/phones`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${sellerA.token}`,
      },
      body: JSON.stringify({
        brand: 'OnePlus',
        model: 'Nord 4',
        ramGb: 8,
        storageGb: 256,
        priceMinor: 2899900,
        listingType: 'used',
        conditionGrade: 'excellent',
        publishImmediately: true,
      }),
    });
    assert.equal(createRes.status, 201);
    const { phone } = (await createRes.json()) as { phone: { id: string; status: string } };
    assert.equal(phone.status, 'pending_review');

    // Hidden from public browse.
    const publicGet = await fetch(`${baseUrl}/api/v1/phones/${phone.id}`);
    assert.equal(publicGet.status, 404);

    // Seller B cannot edit Seller A's listing.
    const crossEdit = await fetch(`${baseUrl}/api/v1/phones/${phone.id}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${sellerB.token}`,
      },
      body: JSON.stringify({ priceMinor: 100000 }),
    });
    assert.equal(crossEdit.status, 403);

    // Seller A cannot self-approve listing.
    const selfApprove = await fetch(`${baseUrl}/api/v1/phones/${phone.id}`, {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${sellerA.token}`,
      },
      body: JSON.stringify({ status: 'available' }),
    });
    assert.equal(selfApprove.status, 403);

    // Moderator sees listing in queue and rejects without reason -> 400.
    const queueRes = await fetch(`${baseUrl}/api/v1/moderation/queue`, {
      headers: { authorization: `Bearer ${mod.token}` },
    });
    assert.equal(queueRes.status, 200);
    const queue = (await queueRes.json()) as { items: Array<{ phone: { id: string } }> };
    assert.ok(queue.items.some((i) => i.phone.id === phone.id));

    const badReject = await fetch(`${baseUrl}/api/v1/moderation/${phone.id}/decision`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${mod.token}`,
      },
      body: JSON.stringify({ decision: 'reject' }),
    });
    assert.equal(badReject.status, 400);

    // Moderator approves -> listing becomes publicly visible.
    const approveRes = await fetch(`${baseUrl}/api/v1/moderation/${phone.id}/decision`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${mod.token}`,
      },
      body: JSON.stringify({ decision: 'approve' }),
    });
    assert.equal(approveRes.status, 200);

    const publicAfter = await fetch(`${baseUrl}/api/v1/phones/${phone.id}`);
    assert.equal(publicAfter.status, 200);
  });
});

test('T7-03: atomic stock lock prevents double-reservation and double-sell', () => {
  catalogStore.reset();
  const entry = catalogStore.create({
    brand: 'Apple',
    model: 'iPhone SE Test',
    title: 'Apple iPhone SE Test (4GB / 64GB)',
    listingType: 'used',
    conditionGrade: 'good',
    ramGb: 4,
    storageGb: 64,
    color: 'Black',
    specs: {},
    battery: { healthPct: 86, source: 'seller_declared', verifiedAt: null },
    warranty: { durationMonths: null, provider: 'tbd', summary: 'TBD' },
    price: { amountMinor: 1500000, currency: 'INR' },
    countryCode: 'IN',
    stockQty: 1,
    status: 'available',
    seller: { id: 's1', displayName: 'Test Seller', sellerType: 'individual', isVerified: false },
    media: [],
  });

  assert.equal(catalogStore.tryReserve(entry.phone.id), true);
  assert.equal(catalogStore.tryReserve(entry.phone.id), false, 'Cannot double reserve');
  assert.equal(catalogStore.tryMarkSold(entry.phone.id, false), false, 'Cannot direct-sell reserved item');
  assert.equal(catalogStore.tryMarkSold(entry.phone.id, true), true);
  assert.equal(catalogStore.tryMarkSold(entry.phone.id, true), false, 'Cannot double sell');
  assert.equal(catalogStore.releaseHold(entry.phone.id), true);
  assert.equal(catalogStore.getById(entry.phone.id)?.phone.status, 'available');
});
