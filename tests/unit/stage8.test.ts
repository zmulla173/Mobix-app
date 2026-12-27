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
import { UserRole } from '../../src/types/roles.ts';

async function withServer(run: (baseUrl: string) => Promise<void>): Promise<void> {
  authStore.clear();
  auditStore.clear();
  catalogStore.reset();
  ordersStore.clear();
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

function createSingleStockPhone(model: string, priceMinor: number): string {
  return catalogStore.create({
    brand: 'Apple',
    model,
    title: `Apple ${model}`,
    listingType: 'used',
    conditionGrade: 'excellent',
    ramGb: 8,
    storageGb: 128,
    color: 'Black',
    specs: {},
    battery: { healthPct: 91, source: 'inspection_partner', verifiedAt: null },
    warranty: { durationMonths: null, provider: 'tbd', summary: 'TBD' },
    price: { amountMinor: priceMinor, currency: 'INR' },
    countryCode: 'IN',
    stockQty: 1,
    status: 'available',
    seller: { id: 'sel_test', displayName: 'Test Seller', sellerType: 'individual', isVerified: true },
    media: [],
    isMockData: true,
  }).phone.id;
}

test('T8-01: delivery PIN check validates format and keeps serviceability/fees TBD', async () => {
  await withServer(async (baseUrl) => {
    const validRes = await fetch(`${baseUrl}/api/v1/delivery/check?postalCode=560001`);
    assert.equal(validRes.status, 200);
    const validBody = (await validRes.json()) as {
      isFormatValid: boolean;
      serviceable: boolean | null;
      status: string;
      shippingFee: number | null;
      estimatedDays: number | null;
    };
    assert.equal(validBody.isFormatValid, true);
    assert.equal(validBody.serviceable, null);
    assert.equal(validBody.status, 'TBD');
    assert.equal(validBody.shippingFee, null);
    assert.equal(validBody.estimatedDays, null);

    const invalidRes = await fetch(`${baseUrl}/api/v1/delivery/check?postalCode=0012`);
    assert.equal(invalidRes.status, 200);
    const invalidBody = (await invalidRes.json()) as { isFormatValid: boolean; serviceable: boolean };
    assert.equal(invalidBody.isFormatValid, false);
    assert.equal(invalidBody.serviceable, false);
  });
});

test('T8-02: wishlist and cart persist per user with server-calculated subtotal', async () => {
  await withServer(async (baseUrl) => {
    const buyerA = await loginAs(baseUrl, 'Buyer A', 'ba@example.com', UserRole.BUYER);
    const buyerB = await loginAs(baseUrl, 'Buyer B', 'bb@example.com', UserRole.BUYER);
    const phoneId = createSingleStockPhone('iPhone 15 Test', 5999900);

    // Unauthenticated blocked.
    assert.equal((await fetch(`${baseUrl}/api/v1/cart`)).status, 401);

    // Wishlist add / list / remove.
    const wishAdd = await fetch(`${baseUrl}/api/v1/wishlist`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerA.token}`,
      },
      body: JSON.stringify({ phoneId }),
    });
    assert.equal(wishAdd.status, 201);

    const wishB = (await (
      await fetch(`${baseUrl}/api/v1/wishlist`, {
        headers: { authorization: `Bearer ${buyerB.token}` },
      })
    ).json()) as { items: unknown[] };
    assert.equal(wishB.items.length, 0);

    const wishDel = await fetch(`${baseUrl}/api/v1/wishlist/${phoneId}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${buyerA.token}` },
    });
    assert.equal(wishDel.status, 200);

    // Cart add ignores any fake client price and computes subtotal server-side.
    const cartAdd = await fetch(`${baseUrl}/api/v1/cart`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerA.token}`,
      },
      body: JSON.stringify({ phoneId, quantity: 1, priceMinor: 100 }),
    });
    assert.equal(cartAdd.status, 201);

    const cartA = (await (
      await fetch(`${baseUrl}/api/v1/cart`, {
        headers: { authorization: `Bearer ${buyerA.token}` },
      })
    ).json()) as { items: unknown[]; subtotal: { amountMinor: number; currency: string } };
    assert.equal(cartA.items.length, 1);
    assert.equal(cartA.subtotal.amountMinor, 5999900);
    assert.equal(cartA.subtotal.currency, 'INR');

    const cartDel = await fetch(`${baseUrl}/api/v1/cart/${phoneId}`, {
      method: 'DELETE',
      headers: { authorization: `Bearer ${buyerA.token}` },
    });
    assert.equal(cartDel.status, 200);
  });
});

test('T8-03: reservation hold endpoint stays gated behind FEATURE_TBD', async () => {
  await withServer(async (baseUrl) => {
    const buyer = await loginAs(baseUrl, 'Buyer', 'res@example.com', UserRole.BUYER);
    const phoneId = createSingleStockPhone('iPhone 14 Res', 4500000);
    const res = await fetch(`${baseUrl}/api/v1/reservations`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyer.token}`,
      },
      body: JSON.stringify({ phoneId }),
    });
    assert.equal(res.status, 409);
    const body = (await res.json()) as { code: string; details: { referenceId: string } };
    assert.equal(body.code, 'FEATURE_TBD');
    assert.equal(body.details.referenceId, 'TBD-01');
  });
});

test('T8-04: orders ignore tampered prices, enforce ownership, and block raw card fields', async () => {
  await withServer(async (baseUrl) => {
    const buyerA = await loginAs(baseUrl, 'Buyer A', 'oa@example.com', UserRole.BUYER);
    const buyerB = await loginAs(baseUrl, 'Buyer B', 'ob@example.com', UserRole.BUYER);
    const support = await loginAs(baseUrl, 'Support', 'sup@example.com', UserRole.SUPPORT_AGENT);
    const phoneId = createSingleStockPhone('iPhone 16 Pro Test', 9999900);

    // Reject card/CVV fields on order creation.
    const pciRes = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerA.token}`,
      },
      body: JSON.stringify({
        postalCode: '560001',
        items: [{ phoneId, quantity: 1 }],
        cardNumber: '4111111111111111',
      }),
    });
    assert.equal(pciRes.status, 400);

    // Tampered client price/total MUST be ignored.
    const createRes = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerA.token}`,
      },
      body: JSON.stringify({
        postalCode: '560001',
        items: [{ phoneId, quantity: 1, unitPrice: 100 }],
        subtotal: 100,
        total: 100,
        discount: 9999800,
      }),
    });
    assert.equal(createRes.status, 201);
    const { order } = (await createRes.json()) as {
      order: { id: string; status: string; total: { amountMinor: number } };
    };
    assert.equal(order.status, 'pending_payment');
    assert.equal(order.total.amountMinor, 9999900);

    // Buyer B cannot read Buyer A's order or create payment intent for it.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/orders/${order.id}`, {
          headers: { authorization: `Bearer ${buyerB.token}` },
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/payments/create-intent`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${buyerB.token}`,
          },
          body: JSON.stringify({ orderId: order.id }),
        })
      ).status,
      403
    );

    // Support agent with order:read_any CAN inspect order.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/orders/${order.id}`, {
          headers: { authorization: `Bearer ${support.token}` },
        })
      ).status,
      200
    );
  });
});

test('T8-05: double-purchase of single-stock phone is blocked and partial order rolls back holds', async () => {
  await withServer(async (baseUrl) => {
    const buyerA = await loginAs(baseUrl, 'Buyer A', 'da@example.com', UserRole.BUYER);
    const buyerB = await loginAs(baseUrl, 'Buyer B', 'db@example.com', UserRole.BUYER);
    const phone1 = createSingleStockPhone('Unique Phone 1', 3500000);
    const phone2 = createSingleStockPhone('Unique Phone 2', 2500000);

    // First buyer purchases phone1.
    const o1 = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerA.token}`,
      },
      body: JSON.stringify({ postalCode: '400001', items: [{ phoneId: phone1, quantity: 1 }] }),
    });
    assert.equal(o1.status, 201);

    // Second buyer cannot purchase phone1.
    const o2 = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerB.token}`,
      },
      body: JSON.stringify({ postalCode: '400001', items: [{ phoneId: phone1, quantity: 1 }] }),
    });
    assert.equal(o2.status, 409);

    // Multi-item order containing available phone2 + unavailable phone1 must leave phone2 available.
    const o3 = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerB.token}`,
      },
      body: JSON.stringify({
        postalCode: '400001',
        items: [
          { phoneId: phone2, quantity: 1 },
          { phoneId: phone1, quantity: 1 },
        ],
      }),
    });
    assert.equal(o3.status, 409);
    assert.equal(catalogStore.getById(phone2)?.phone.status, 'available');
    assert.equal(catalogStore.getById(phone2)?.phone.stockQty, 1);
  });
});

test('T8-06: payment verify blocks forged HMAC, preserves pending hold, confirms valid HMAC, prevents replay', async () => {
  await withServer(async (baseUrl) => {
    const buyer = await loginAs(baseUrl, 'Buyer', 'pay@example.com', UserRole.BUYER);
    const phoneId = createSingleStockPhone('Verify Phone', 4800000);

    // Add to cart and create order from cart.
    await fetch(`${baseUrl}/api/v1/cart`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyer.token}`,
      },
      body: JSON.stringify({ phoneId, quantity: 1 }),
    });

    const orderRes = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyer.token}`,
      },
      body: JSON.stringify({ postalCode: '110001' }),
    });
    assert.equal(orderRes.status, 201);
    const { order } = (await orderRes.json()) as { order: { id: string } };

    // Create intent ignores client amountMinor.
    const intentRes = await fetch(`${baseUrl}/api/v1/payments/create-intent`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyer.token}`,
      },
      body: JSON.stringify({ orderId: order.id, method: 'upi', amountMinor: 1 }),
    });
    assert.equal(intentRes.status, 201);
    const { payment } = (await intentRes.json()) as {
      payment: { id: string; gatewayOrderRef: string; amount: { amountMinor: number } };
    };
    assert.equal(payment.amount.amountMinor, 4800000);

    // Forged signature rejected -> order stays pending_payment, phone stays reserved.
    const badSig = await fetch(`${baseUrl}/api/v1/payments/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyer.token}`,
      },
      body: JSON.stringify({
        paymentId: payment.id,
        gatewayOrderRef: payment.gatewayOrderRef,
        gatewayPaymentRef: 'pay_ref_123',
        signature: 'forged_signature_value',
        outcome: 'succeeded',
      }),
    });
    assert.equal(badSig.status, 400);
    assert.equal(ordersStore.getOrderRecord(order.id)?.order.status, 'pending_payment');
    assert.equal(catalogStore.getById(phoneId)?.phone.status, 'reserved');

    // Pending outcome leaves hold active.
    const pendRes = await fetch(`${baseUrl}/api/v1/payments/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyer.token}`,
      },
      body: JSON.stringify({
        paymentId: payment.id,
        gatewayOrderRef: payment.gatewayOrderRef,
        outcome: 'pending',
      }),
    });
    assert.equal(pendRes.status, 200);
    assert.equal(catalogStore.getById(phoneId)?.phone.status, 'reserved');

    // Valid HMAC confirms payment & order, marks phone sold, clears cart.
    const validSignature = computePaymentSignature(payment.gatewayOrderRef, 'pay_ref_valid_1');
    const okRes = await fetch(`${baseUrl}/api/v1/payments/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyer.token}`,
      },
      body: JSON.stringify({
        paymentId: payment.id,
        gatewayOrderRef: payment.gatewayOrderRef,
        gatewayPaymentRef: 'pay_ref_valid_1',
        signature: validSignature,
        outcome: 'succeeded',
      }),
    });
    assert.equal(okRes.status, 200);
    assert.equal(ordersStore.getOrderRecord(order.id)?.order.status, 'confirmed');
    assert.equal(catalogStore.getById(phoneId)?.phone.status, 'sold');
    assert.equal(ordersStore.listCart(buyer.userId).length, 0);

    // Replay blocked.
    const replayRes = await fetch(`${baseUrl}/api/v1/payments/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyer.token}`,
      },
      body: JSON.stringify({
        paymentId: payment.id,
        gatewayOrderRef: payment.gatewayOrderRef,
        gatewayPaymentRef: 'pay_ref_valid_1',
        signature: validSignature,
        outcome: 'succeeded',
      }),
    });
    assert.equal(replayRes.status, 409);
  });
});

test('T8-07: failed payment cancels order and releases stock hold once so phone can be re-ordered', async () => {
  await withServer(async (baseUrl) => {
    const buyerA = await loginAs(baseUrl, 'Buyer A', 'fa@example.com', UserRole.BUYER);
    const buyerB = await loginAs(baseUrl, 'Buyer B', 'fb@example.com', UserRole.BUYER);
    const phoneId = createSingleStockPhone('Retry Phone', 3200000);

    const orderRes = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerA.token}`,
      },
      body: JSON.stringify({ postalCode: '600001', items: [{ phoneId, quantity: 1 }] }),
    });
    const { order } = (await orderRes.json()) as { order: { id: string } };
    const intentRes = await fetch(`${baseUrl}/api/v1/payments/create-intent`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerA.token}`,
      },
      body: JSON.stringify({ orderId: order.id }),
    });
    const { payment } = (await intentRes.json()) as { payment: { id: string } };

    const failRes = await fetch(`${baseUrl}/api/v1/payments/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerA.token}`,
      },
      body: JSON.stringify({ paymentId: payment.id, outcome: 'failed' }),
    });
    assert.equal(failRes.status, 200);
    assert.equal(ordersStore.getOrderRecord(order.id)?.order.status, 'cancelled');
    assert.equal(catalogStore.getById(phoneId)?.phone.status, 'available');
    assert.equal(catalogStore.getById(phoneId)?.phone.stockQty, 1);

    // Repeating failed verify cannot double-restore stock.
    const repeatFail = await fetch(`${baseUrl}/api/v1/payments/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerA.token}`,
      },
      body: JSON.stringify({ paymentId: payment.id, outcome: 'failed' }),
    });
    assert.equal(repeatFail.status, 409);
    assert.equal(catalogStore.getById(phoneId)?.phone.stockQty, 1);

    // Buyer B can now purchase the released phone.
    const buyAgain = await fetch(`${baseUrl}/api/v1/orders`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerB.token}`,
      },
      body: JSON.stringify({ postalCode: '600001', items: [{ phoneId, quantity: 1 }] }),
    });
    assert.equal(buyAgain.status, 201);
  });
});
