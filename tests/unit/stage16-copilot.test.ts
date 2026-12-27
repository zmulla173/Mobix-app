import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../../server/app.ts';
import { auditStore } from '../../server/modules/audit/audit.store.ts';
import { authStore } from '../../server/modules/auth/auth.store.ts';
import { ordersStore } from '../../server/modules/cart-orders/orders.store.ts';
import { catalogStore } from '../../server/modules/catalog/catalog.store.ts';
import { executeCopilotTools } from '../../server/modules/copilot/copilot.tools.ts';
import { postSaleStore } from '../../server/modules/post-sale/postSale.store.ts';
import { buildDemoBiDataset, DEMO_BI_FINANCIAL_CONFIG } from '../../src/data/biDemoDataset.ts';
import {
  buildCopilotContextFromDataset,
  computeUnderperformingListings,
} from '../../src/lib/copilotTypes.ts';
import { UserRole } from '../../src/types/roles.ts';

async function withServer(run: (baseUrl: string) => Promise<void>): Promise<void> {
  authStore.clear();
  auditStore.clear();
  catalogStore.reset();
  ordersStore.clear();
  postSaleStore.clear();
  const server = http.createServer(createApp());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    server.close();
    throw new Error('Could not bind server');
  }
  try {
    await run(`http://127.0.0.1:${addr.port}`);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
}

async function loginAs(baseUrl: string, email: string, role: UserRole): Promise<string> {
  authStore.createUser({
    fullName: `${role} User`,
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
  const body = (await res.json()) as { token: string };
  return body.token;
}

test('T16-01: executeCopilotTools routes read-only tools and generates interactive charts for core questions', () => {
  const fixedNow = Date.UTC(2026, 11, 24, 9, 0, 0);
  const ctx = buildCopilotContextFromDataset({
    dataset: buildDemoBiDataset(fixedNow),
    financialConfig: DEMO_BI_FINANCIAL_CONFIG,
    sourceLabel: 'Isolated Demo Preview',
    isDemoPreview: true,
    nowMs: fixedNow,
  });

  const revPlan = executeCopilotTools("What is this month's revenue?", ctx);
  assert.ok(revPlan.toolCalls.some((t) => t.name === 'get_financial_summary'));
  assert.ok(revPlan.toolCalls.every((t) => t.readOnly === true));
  assert.ok(revPlan.suggestedChart);

  const brandPlan = executeCopilotTools('Which smartphone brand sells the most?', ctx);
  assert.ok(brandPlan.toolCalls.some((t) => t.name === 'get_top_brands'));
  assert.equal(brandPlan.suggestedChart?.xKey, 'brand');

  const sellerPlan = executeCopilotTools('Who are my top sellers?', ctx);
  assert.ok(sellerPlan.toolCalls.some((t) => t.name === 'get_top_sellers'));
  assert.equal(sellerPlan.suggestedChart?.xKey, 'seller');

  const dropPlan = executeCopilotTools('Why did sales decrease? Compare this month with last month.', ctx);
  assert.ok(dropPlan.toolCalls.some((t) => t.name === 'compare_periods'));
  const projTool = dropPlan.toolCalls.find((t) => t.name === 'get_simple_projection');
  assert.equal(projTool?.summary.label, 'PREDICTION_NOT_ACTUAL');

  const underPlan = executeCopilotTools('Which products are underperforming?', ctx);
  assert.ok(underPlan.toolCalls.some((t) => t.name === 'get_underperforming_products'));

  const pendingPlan = executeCopilotTools('How many orders are pending?', ctx);
  assert.ok(pendingPlan.toolCalls.some((t) => t.name === 'get_pending_orders_summary'));
});

test('T16-02: computeUnderperformingListings excludes demo listings and sorts zero-sale phones first', () => {
  const fixedNow = Date.UTC(2026, 11, 24, 9, 0, 0);
  const items = computeUnderperformingListings(
    {
      orders: [
        {
          id: 'ord_1',
          status: 'delivered',
          totalMinor: 5_000_000,
          currency: 'INR',
          userId: 'u1',
          items: [{ phoneId: 'real_fast', titleSnapshot: 'Fast Phone', unitPriceMinor: 5_000_000, quantity: 3 }],
          createdAt: '2026-12-20T00:00:00Z',
        },
      ],
      payments: [],
      returns: [],
      users: [],
      sellers: [],
      listings: [
        {
          id: 'demo_phone',
          brand: 'Apple',
          title: 'Demo Phone',
          priceMinor: 7_000_000,
          currency: 'INR',
          status: 'available',
          stockQty: 5,
          sellerId: 's_demo',
          sellerName: 'Demo Seller',
          isDemo: true,
          createdAt: '2026-11-01T00:00:00Z',
        },
        {
          id: 'real_slow',
          brand: 'Nothing',
          title: 'Nothing Phone (2)',
          priceMinor: 3_000_000,
          currency: 'INR',
          status: 'available',
          stockQty: 4,
          sellerId: 's1',
          sellerName: 'Real Store',
          isDemo: false,
          createdAt: '2026-11-01T00:00:00Z',
        },
        {
          id: 'real_fast',
          brand: 'Apple',
          title: 'Fast Phone',
          priceMinor: 5_000_000,
          currency: 'INR',
          status: 'available',
          stockQty: 2,
          sellerId: 's1',
          sellerName: 'Real Store',
          isDemo: false,
          createdAt: '2026-11-01T00:00:00Z',
        },
      ],
    },
    fixedNow
  );

  assert.equal(items.length, 2);
  assert.equal(items[0].title, 'Nothing Phone (2)');
  assert.equal(items[0].unitsSold, 0);
  assert.ok(!items.some((i) => i.title === 'Demo Phone'));
});

test('T16-03: /api/v1/admin/copilot/* enforces RBAC, handles empty live stores, and answers grounded queries', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    await withServer(async (baseUrl) => {
      // Guest -> 401
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/admin/copilot/chat`, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ question: 'How many orders are pending?' }),
          })
        ).status,
        401
      );

      const buyerToken = await loginAs(baseUrl, 'buyer-cp@example.com', UserRole.BUYER);
      const modToken = await loginAs(baseUrl, 'mod-cp@example.com', UserRole.MODERATOR);
      const adminToken = await loginAs(baseUrl, 'admin-cp@example.com', UserRole.ADMIN);

      // Buyer & Moderator -> 403
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/admin/copilot/suggestions`, {
            headers: { Authorization: `Bearer ${buyerToken}` },
          })
        ).status,
        403
      );
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/admin/copilot/chat`, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              Authorization: `Bearer ${modToken}`,
            },
            body: JSON.stringify({ question: "What is this month's revenue?" }),
          })
        ).status,
        403
      );

      // Admin -> suggestions
      const sugRes = await fetch(`${baseUrl}/api/v1/admin/copilot/suggestions`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(sugRes.status, 200);
      const sugBody = (await sugRes.json()) as { suggestions: string[] };
      assert.ok(sugBody.suggestions.length >= 7);

      // Admin -> empty live server_api store stays honest (0 orders, TBD revenue)
      const liveRes = await fetch(`${baseUrl}/api/v1/admin/copilot/chat`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          question: "What is this month's revenue?",
          dataSource: 'server_api',
        }),
      });
      assert.equal(liveRes.status, 200);
      const liveBody = (await liveRes.json()) as {
        response: {
          answer: string;
          provider: string;
          toolsUsed: string[];
          isDemoPreview: boolean;
        };
      };
      assert.equal(liveBody.response.provider, 'deterministic_fallback');
      assert.equal(liveBody.response.isDemoPreview, false);
      assert.match(liveBody.response.answer, /TBD/i);
      assert.ok(liveBody.response.toolsUsed.includes('get_financial_summary'));

      // Admin -> demo_preview context returns real computed brand chart + followUps
      const demoCtx = buildCopilotContextFromDataset({
        dataset: buildDemoBiDataset(),
        financialConfig: DEMO_BI_FINANCIAL_CONFIG,
        sourceLabel: 'Isolated Demo Preview',
        isDemoPreview: true,
      });
      const brandRes = await fetch(`${baseUrl}/api/v1/admin/copilot/chat`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          question: 'Which smartphone brand sells the most?',
          dataSource: 'demo_preview',
          context: demoCtx,
          history: [{ role: 'user', content: "What is this month's revenue?" }],
        }),
      });
      assert.equal(brandRes.status, 200);
      const brandBody = (await brandRes.json()) as {
        response: {
          isDemoPreview: boolean;
          actualFacts: string[];
          chart: { xKey: string; data: unknown[] } | null;
          followUps: string[];
        };
      };
      assert.equal(brandBody.response.isDemoPreview, true);
      assert.ok(brandBody.response.actualFacts.length > 0);
      assert.equal(brandBody.response.chart?.xKey, 'brand');
      assert.ok((brandBody.response.chart?.data.length ?? 0) > 0);
      assert.ok(brandBody.response.followUps.length > 0);
    });
  } finally {
    if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
  }
});
