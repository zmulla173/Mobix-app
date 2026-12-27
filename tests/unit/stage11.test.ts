import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../../server/app.ts';
import { generateAiReply } from '../../server/modules/ai/ai.provider.ts';
import { aiConfirmationStore } from '../../server/modules/ai/ai.tools.ts';
import { auditStore } from '../../server/modules/audit/audit.store.ts';
import { authStore } from '../../server/modules/auth/auth.store.ts';
import { ordersStore } from '../../server/modules/cart-orders/orders.store.ts';
import { catalogStore } from '../../server/modules/catalog/catalog.store.ts';
import { postSaleStore } from '../../server/modules/post-sale/postSale.store.ts';
import { UserRole } from '../../src/types/roles.ts';

async function withServer(run: (baseUrl: string) => Promise<void>): Promise<void> {
  authStore.clear();
  auditStore.clear();
  catalogStore.reset();
  ordersStore.clear();
  postSaleStore.clear();
  aiConfirmationStore.clear();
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

test('T11-01: /api/v1/ai/chat blocks OTP, password, card, CVV, and PIN server-side', async () => {
  await withServer(async (baseUrl) => {
    for (const payload of [
      { message: 'My OTP is 492011' },
      { message: 'My password is SecretPassword9' },
      { message: 'Card 4111 1111 1111 1111' },
      { message: 'help', otp: '123456' },
      { message: 'help', cardNumber: '4111111111111111' },
    ]) {
      const res = await fetch(`${baseUrl}/api/v1/ai/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 400);
      const body = (await res.json()) as { code: string };
      assert.equal(body.code, 'SENSITIVE_INPUT_BLOCKED');
    }
  });
});

test('T11-02: live-tools fallback grounds phone search, keeps TBD policies, and protects orders', async () => {
  const prevOpenAiKey = process.env.OPENAI_API_KEY;
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  try {
    await withServer(async (baseUrl) => {
      const phoneRes = await fetch(`${baseUrl}/api/v1/ai/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'Show refurbished phones under 60000' }),
      });
      assert.equal(phoneRes.status, 200);
      const phoneBody = (await phoneRes.json()) as {
        provider: string;
        message: {
          content: string;
          phones: Array<{ listingType: string; price: { amountMinor: number } }>;
        };
      };
      assert.equal(phoneBody.provider, 'live_tools_fallback');
      assert.ok(phoneBody.message.phones.length > 0);
      assert.ok(phoneBody.message.phones.every((p) => p.listingType === 'refurbished'));
      assert.ok(phoneBody.message.phones.every((p) => p.price.amountMinor <= 6_000_000));

      const pinRes = await fetch(`${baseUrl}/api/v1/ai/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'Can you deliver to PIN code 560001?' }),
      });
      const pinBody = (await pinRes.json()) as { message: { content: string } };
      assert.match(pinBody.message.content, /TBD/i);

      const retRes = await fetch(`${baseUrl}/api/v1/ai/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'What is your 24 hour return policy?' }),
      });
      const retBody = (await retRes.json()) as { message: { content: string } };
      assert.match(retBody.message.content, /TBD/i);

      const guestOrders = await fetch(`${baseUrl}/api/v1/ai/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message: 'Track my order' }),
      });
      const guestBody = (await guestOrders.json()) as { message: { content: string } };
      assert.match(guestBody.message.content, /sign in/i);
    });
  } finally {
    if (prevOpenAiKey !== undefined) process.env.OPENAI_API_KEY = prevOpenAiKey;
    if (prevGeminiKey !== undefined) process.env.GEMINI_API_KEY = prevGeminiKey;
  }
});

test('T11-03: OpenAI Responses API adapter executes tool loop with store=false and confirmation-gated writes', async () => {
  catalogStore.reset();
  aiConfirmationStore.clear();
  ordersStore.clear();
  const prevKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = 'test-openai-key-never-logged';
  const firstPhone = catalogStore.listAvailable()[0];
  let callCount = 0;

  try {
    const fakeFetch: typeof fetch = async (url, init) => {
      assert.equal(String(url), 'https://api.openai.com/v1/responses');
      const headers = init?.headers as Record<string, string>;
      assert.equal(headers.authorization, 'Bearer test-openai-key-never-logged');
      const body = JSON.parse(String(init?.body)) as { store: boolean; input: unknown[] };
      assert.equal(body.store, false);

      callCount += 1;
      if (callCount === 1) {
        return new Response(
          JSON.stringify({
            id: 'resp_1',
            output: [
              {
                type: 'function_call',
                call_id: 'call_1',
                name: 'propose_add_to_cart',
                arguments: JSON.stringify({ phoneId: firstPhone.id, quantity: 1 }),
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({
          id: 'resp_2',
          output_text: 'I prepared a confirmation card to add that phone to your cart.',
          output: [],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    };

    const reply = await generateAiReply({
      message: `Add ${firstPhone.title} to my cart`,
      user: { userId: 'usr_1', role: UserRole.BUYER, email: 'b@example.com' },
      fetchImpl: fakeFetch,
    });

    assert.equal(callCount, 2);
    assert.equal(reply.provider, 'openai');
    assert.ok(reply.pendingConfirmation);
    assert.equal(reply.pendingConfirmation?.status, 'pending');
    // Crucial: cart MUST stay empty until user explicitly confirms via /ai/confirm.
    assert.equal(ordersStore.listCart('usr_1').length, 0);
  } finally {
    if (prevKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = prevKey;
  }
});

test('T11-04: /api/v1/ai/confirm enforces ownership, cancellation, execution, and replay protection', async () => {
  await withServer(async (baseUrl) => {
    const buyerA = await loginAs(baseUrl, 'Buyer A', 'ca@example.com', UserRole.BUYER);
    const buyerB = await loginAs(baseUrl, 'Buyer B', 'cb@example.com', UserRole.BUYER);
    const phone = catalogStore.listAvailable()[0];

    const pending = aiConfirmationStore.create({
      ownerUserId: buyerA.userId,
      toolName: 'add_to_cart',
      actionType: 'add_to_cart',
      summary: `Add ${phone.title} to cart`,
      details: { Phone: phone.title },
      payload: { phoneId: phone.id, quantity: 1 },
    });

    // Unauthenticated blocked.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/ai/confirm`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            confirmationId: pending.confirmation.confirmationId,
            decision: 'confirmed',
          }),
        })
      ).status,
      401
    );

    // Cross-user blocked.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/ai/confirm`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${buyerB.token}` },
          body: JSON.stringify({
            confirmationId: pending.confirmation.confirmationId,
            decision: 'confirmed',
          }),
        })
      ).status,
      403
    );

    // Owner confirms -> cart updated!
    const okRes = await fetch(`${baseUrl}/api/v1/ai/confirm`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${buyerA.token}` },
      body: JSON.stringify({
        confirmationId: pending.confirmation.confirmationId,
        decision: 'confirmed',
      }),
    });
    assert.equal(okRes.status, 200);
    assert.equal(ordersStore.listCart(buyerA.userId).length, 1);

    // Replay blocked.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/ai/confirm`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${buyerA.token}` },
          body: JSON.stringify({
            confirmationId: pending.confirmation.confirmationId,
            decision: 'confirmed',
          }),
        })
      ).status,
      409
    );

    // Cancel leaves wishlist empty.
    const cancelPending = aiConfirmationStore.create({
      ownerUserId: buyerA.userId,
      toolName: 'add_to_wishlist',
      actionType: 'add_to_wishlist',
      summary: `Add ${phone.title} to wishlist`,
      details: { Phone: phone.title },
      payload: { phoneId: phone.id },
    });
    const cancelRes = await fetch(`${baseUrl}/api/v1/ai/confirm`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${buyerA.token}` },
      body: JSON.stringify({
        confirmationId: cancelPending.confirmation.confirmationId,
        decision: 'cancelled',
      }),
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(ordersStore.listWishlist(buyerA.userId).length, 0);
  });
});
