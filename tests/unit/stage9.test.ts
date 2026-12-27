import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../../server/app.ts';
import { auditStore } from '../../server/modules/audit/audit.store.ts';
import { authStore } from '../../server/modules/auth/auth.store.ts';
import {
  computePaymentSignature,
  ordersStore,
} from '../../server/modules/cart-orders/orders.store.ts';
import { catalogStore } from '../../server/modules/catalog/catalog.store.ts';
import { postSaleStore } from '../../server/modules/post-sale/postSale.store.ts';
import { tradeInStore } from '../../server/modules/trade-in/tradeIn.store.ts';
import { UserRole } from '../../src/types/roles.ts';

async function withServer(run: (baseUrl: string) => Promise<void>): Promise<void> {
  authStore.clear();
  auditStore.clear();
  catalogStore.reset();
  ordersStore.clear();
  tradeInStore.clear();
  postSaleStore.clear();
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

function createAvailablePhone(model: string, priceMinor: number): string {
  return catalogStore.create({
    brand: 'Samsung',
    model,
    title: `Samsung ${model}`,
    listingType: 'refurbished',
    conditionGrade: 'excellent',
    ramGb: 8,
    storageGb: 256,
    color: 'Black',
    specs: {},
    battery: { healthPct: 90, source: 'inspection_partner', verifiedAt: null },
    warranty: { durationMonths: null, provider: 'tbd', summary: 'TBD' },
    price: { amountMinor: priceMinor, currency: 'INR' },
    countryCode: 'IN',
    stockQty: 1,
    status: 'available',
    seller: { id: 'sel_1', displayName: 'Test Seller', sellerType: 'business', isVerified: true },
    media: [],
    isMockData: true,
  }).phone.id;
}

async function createConfirmedOrder(
  baseUrl: string,
  token: string,
  phoneId: string
): Promise<string> {
  const oRes = await fetch(`${baseUrl}/api/v1/orders`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ postalCode: '560001', items: [{ phoneId, quantity: 1 }] }),
  });
  const { order } = (await oRes.json()) as { order: { id: string } };
  const iRes = await fetch(`${baseUrl}/api/v1/payments/create-intent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ orderId: order.id }),
  });
  const { payment } = (await iRes.json()) as { payment: { id: string; gatewayOrderRef: string } };
  const sig = computePaymentSignature(payment.gatewayOrderRef, `pay_${order.id}`);
  await fetch(`${baseUrl}/api/v1/payments/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({
      paymentId: payment.id,
      gatewayOrderRef: payment.gatewayOrderRef,
      gatewayPaymentRef: `pay_${order.id}`,
      signature: sig,
      outcome: 'succeeded',
    }),
  });
  return order.id;
}

test('T9-01: sell estimate stays TBD-03, photo URLs validated, moderation decisions enforced', async () => {
  await withServer(async (baseUrl) => {
    const buyer = await loginAs(baseUrl, 'Riya Buyer', 'riya@example.com', UserRole.BUYER);
    const mod = await loginAs(baseUrl, 'Mod User', 'mod9@example.com', UserRole.MODERATOR);

    const estRes = await fetch(`${baseUrl}/api/v1/sell-requests/estimate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ brand: 'Apple', model: 'iPhone 13' }),
    });
    assert.equal(estRes.status, 200);
    const est = (await estRes.json()) as { estimatedPrice: number | null; status: string; referenceId: string };
    assert.equal(est.estimatedPrice, null);
    assert.equal(est.status, 'TBD');
    assert.equal(est.referenceId, 'TBD-03');

    // Reject javascript: URL in photoUrls.
    const badPhoto = await fetch(`${baseUrl}/api/v1/sell-requests`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${buyer.token}` },
      body: JSON.stringify({
        brand: 'Apple',
        model: 'iPhone 13',
        ramGb: 4,
        storageGb: 128,
        expectedPriceInr: 30000,
        photoUrls: ['javascript:alert(1)'],
      }),
    });
    assert.equal(badPhoto.status, 400);

    // Valid sell request stays submitted with null estimate.
    const okSell = await fetch(`${baseUrl}/api/v1/sell-requests`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${buyer.token}` },
      body: JSON.stringify({
        brand: 'Apple',
        model: 'iPhone 13',
        ramGb: 4,
        storageGb: 128,
        expectedPriceInr: 30000,
        battery: { healthPct: 87, source: 'seller_declared' },
      }),
    });
    assert.equal(okSell.status, 201);
    const { sellRequest } = (await okSell.json()) as {
      sellRequest: { id: string; status: string; estimatedPrice: null };
    };
    assert.equal(sellRequest.status, 'submitted');
    assert.equal(sellRequest.estimatedPrice, null);

    // Buyer cannot moderate.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/sell-requests/${sellRequest.id}/decision`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${buyer.token}` },
          body: JSON.stringify({ decision: 'approved' }),
        })
      ).status,
      403
    );

    // Moderator reject requires reason.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/sell-requests/${sellRequest.id}/decision`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${mod.token}` },
          body: JSON.stringify({ decision: 'rejected' }),
        })
      ).status,
      400
    );

    const approve = await fetch(`${baseUrl}/api/v1/sell-requests/${sellRequest.id}/decision`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${mod.token}` },
      body: JSON.stringify({ decision: 'approved', note: 'Specs look accurate' }),
    });
    assert.equal(approve.status, 200);
  });
});

test('T9-02: exchange inspection is restricted to assigned inspection partner or admin', async () => {
  await withServer(async (baseUrl) => {
    const buyer = await loginAs(baseUrl, 'Buyer', 'exb@example.com', UserRole.BUYER);
    const mod = await loginAs(baseUrl, 'Mod', 'exm@example.com', UserRole.MODERATOR);
    const inspA = await loginAs(baseUrl, 'Inspector A', 'ia@example.com', UserRole.INSPECTION_PARTNER);
    const inspB = await loginAs(baseUrl, 'Inspector B', 'ib@example.com', UserRole.INSPECTION_PARTNER);

    const exRes = await fetch(`${baseUrl}/api/v1/exchanges`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${buyer.token}` },
      body: JSON.stringify({ oldBrand: 'OnePlus', oldModel: '9 Pro', storageGb: 256, turnsOn: true }),
    });
    assert.equal(exRes.status, 201);
    const { exchange } = (await exRes.json()) as { exchange: { id: string; estimatedValue: null } };
    assert.equal(exchange.estimatedValue, null);

    // Buyer and moderator cannot submit inspection.
    for (const badToken of [buyer.token, mod.token]) {
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/exchanges/${exchange.id}/inspect`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${badToken}` },
            body: JSON.stringify({ finalOfferInr: 12000 }),
          })
        ).status,
        403
      );
    }

    // Inspector A claims and submits final offer.
    const okInsp = await fetch(`${baseUrl}/api/v1/exchanges/${exchange.id}/inspect`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${inspA.token}` },
      body: JSON.stringify({ finalOfferInr: 14500, notes: 'Clean frame, slight battery wear.' }),
    });
    assert.equal(okInsp.status, 200);
    const body = (await okInsp.json()) as { exchange: { status: string; finalOffer: { amountMinor: number } } };
    assert.equal(body.exchange.status, 'final_offer_sent');
    assert.equal(body.exchange.finalOffer.amountMinor, 1450000);

    // Inspector B cannot overwrite Inspector A's exchange.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/exchanges/${exchange.id}/inspect`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${inspB.token}` },
          body: JSON.stringify({ finalOfferInr: 9000 }),
        })
      ).status,
      403
    );
  });
});

test('T9-03: returns enforce ownership, reject unpaid orders, block duplicates, keep TBD-06', async () => {
  await withServer(async (baseUrl) => {
    const buyerA = await loginAs(baseUrl, 'Buyer A', 'ra@example.com', UserRole.BUYER);
    const buyerB = await loginAs(baseUrl, 'Buyer B', 'rb@example.com', UserRole.BUYER);
    const phone1 = createAvailablePhone('S24 Unpaid', 6000000);
    const phone2 = createAvailablePhone('S24 Paid', 6500000);

    const unpaidRes = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${buyerA.token}` },
      body: JSON.stringify({ postalCode: '560001', items: [{ phoneId: phone1, quantity: 1 }] }),
    });
    const { order: unpaid } = (await unpaidRes.json()) as { order: { id: string } };
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/returns`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${buyerA.token}` },
          body: JSON.stringify({ orderId: unpaid.id, reason: 'Changed my mind' }),
        })
      ).status,
      409
    );

    const paidId = await createConfirmedOrder(baseUrl, buyerA.token, phone2);

    // Buyer B cannot file return for Buyer A's order.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/returns`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${buyerB.token}` },
          body: JSON.stringify({ orderId: paidId, reason: 'Trying unauthorized return' }),
        })
      ).status,
      403
    );

    const okRet = await fetch(`${baseUrl}/api/v1/returns`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${buyerA.token}` },
      body: JSON.stringify({ orderId: paidId, reason: 'Screen tint issue spotted' }),
    });
    assert.equal(okRet.status, 201);
    const retBody = (await okRet.json()) as { policyNote: string };
    assert.match(retBody.policyNote, /TBD/i);

    // Duplicate return blocked.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/returns`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${buyerA.token}` },
          body: JSON.stringify({ orderId: paidId, reason: 'Duplicate request' }),
        })
      ).status,
      409
    );
  });
});

test('T9-04: reviews require verified purchase, prevent duplicates, and hide buyer email', async () => {
  await withServer(async (baseUrl) => {
    const buyer = await loginAs(baseUrl, 'Aarav Patel', 'aarav@example.com', UserRole.BUYER);
    const phoneBought = createAvailablePhone('Bought Phone', 4200000);
    const phoneOther = createAvailablePhone('Other Phone', 3100000);
    const orderId = await createConfirmedOrder(baseUrl, buyer.token, phoneBought);

    // Reviewing phone not in order rejected.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/reviews`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${buyer.token}` },
          body: JSON.stringify({
            orderId,
            phoneId: phoneOther,
            rating: 5,
            comment: 'Never actually bought this.',
          }),
        })
      ).status,
      403
    );

    const okRev = await fetch(`${baseUrl}/api/v1/reviews`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${buyer.token}` },
      body: JSON.stringify({
        orderId,
        phoneId: phoneBought,
        rating: 5,
        comment: 'Battery matched the listing readout accurately.',
      }),
    });
    assert.equal(okRev.status, 201);
    const { review } = (await okRev.json()) as {
      review: { isVerifiedPurchase: boolean; authorLabel: string };
    };
    assert.equal(review.isVerifiedPurchase, true);
    assert.equal(review.authorLabel.includes('@'), false);

    // Duplicate blocked.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/reviews`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${buyer.token}` },
          body: JSON.stringify({
            orderId,
            phoneId: phoneBought,
            rating: 4,
            comment: 'Posting twice should fail.',
          }),
        })
      ).status,
      409
    );

    const listRes = await fetch(`${baseUrl}/api/v1/reviews?phoneId=${phoneBought}`);
    assert.equal(listRes.status, 200);
    const listBody = (await listRes.json()) as { items: unknown[] };
    assert.equal(listBody.items.length, 1);
  });
});

test('T9-05: support tickets isolate users, reject secrets, and allow support agents to inspect', async () => {
  await withServer(async (baseUrl) => {
    const buyerA = await loginAs(baseUrl, 'Buyer A', 'ta@example.com', UserRole.BUYER);
    const buyerB = await loginAs(baseUrl, 'Buyer B', 'tb@example.com', UserRole.BUYER);
    const support = await loginAs(baseUrl, 'Support', 'tsup@example.com', UserRole.SUPPORT_AGENT);

    // Block raw password/OTP fields in tickets.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/support/tickets`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${buyerA.token}` },
          body: JSON.stringify({ subject: 'Login help', otp: '123456' }),
        })
      ).status,
      400
    );

    const okTkt = await fetch(`${baseUrl}/api/v1/support/tickets`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${buyerA.token}` },
      body: JSON.stringify({ subject: 'Invoice question', message: 'Need GST invoice copy.' }),
    });
    assert.equal(okTkt.status, 201);
    const { ticket } = (await okTkt.json()) as { ticket: { id: string } };

    // Buyer B blocked from Buyer A's ticket.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/support/tickets/${ticket.id}`, {
          headers: { authorization: `Bearer ${buyerB.token}` },
        })
      ).status,
      403
    );

    // Support agent can view ticket.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/support/tickets/${ticket.id}`, {
          headers: { authorization: `Bearer ${support.token}` },
        })
      ).status,
      200
    );
  });
});

test('T9-06: admin sales reports compute real confirmed totals and stay empty/TBD honestly', async () => {
  await withServer(async (baseUrl) => {
    const buyer = await loginAs(baseUrl, 'Buyer', 'sr@example.com', UserRole.BUYER);
    const admin = await loginAs(baseUrl, 'Admin', 'adm9@example.com', UserRole.ADMIN);

    // Buyer blocked from sales reports.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/admin/reports/sales`, {
          headers: { authorization: `Bearer ${buyer.token}` },
        })
      ).status,
      403
    );

    // Empty state before any confirmed orders.
    const emptyRes = await fetch(`${baseUrl}/api/v1/admin/reports/sales?period=monthly`, {
      headers: { authorization: `Bearer ${admin.token}` },
    });
    assert.equal(emptyRes.status, 200);
    const emptyBody = (await emptyRes.json()) as {
      isEmpty: boolean;
      grossSalesMinorInr: number;
      commissionMinor: null;
      marketplaceFeesStatus: string;
    };
    assert.equal(emptyBody.isEmpty, true);
    assert.equal(emptyBody.grossSalesMinorInr, 0);
    assert.equal(emptyBody.commissionMinor, null);
    assert.equal(emptyBody.marketplaceFeesStatus, 'TBD');

    // One confirmed order + one pending unpaid order.
    const phonePaid = createAvailablePhone('Report Paid', 5000000);
    const phonePending = createAvailablePhone('Report Pending', 2000000);
    await createConfirmedOrder(baseUrl, buyer.token, phonePaid);
    await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${buyer.token}` },
      body: JSON.stringify({ postalCode: '560001', items: [{ phoneId: phonePending, quantity: 1 }] }),
    });

    const liveRes = await fetch(`${baseUrl}/api/v1/admin/reports/sales?period=weekly`, {
      headers: { authorization: `Bearer ${admin.token}` },
    });
    assert.equal(liveRes.status, 200);
    const live = (await liveRes.json()) as {
      isEmpty: boolean;
      confirmedOrderCount: number;
      pendingPaymentCount: number;
      grossSalesMinorInr: number;
    };
    assert.equal(live.isEmpty, false);
    assert.equal(live.confirmedOrderCount, 1);
    assert.equal(live.pendingPaymentCount, 1);
    assert.equal(live.grossSalesMinorInr, 5000000);
  });
});
