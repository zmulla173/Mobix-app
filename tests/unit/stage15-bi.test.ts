import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../../server/app.ts';
import { auditStore } from '../../server/modules/audit/audit.store.ts';
import { authStore } from '../../server/modules/auth/auth.store.ts';
import { ordersStore } from '../../server/modules/cart-orders/orders.store.ts';
import { catalogStore } from '../../server/modules/catalog/catalog.store.ts';
import { postSaleStore } from '../../server/modules/post-sale/postSale.store.ts';
import {
  buildDemoBiDataset,
  DEMO_BI_FINANCIAL_CONFIG,
} from '../../src/data/biDemoDataset.ts';
import {
  buildAnonymizedBiSnapshot,
  buildBiReportCsv,
  computeBiReport,
  escapeCsvCell,
  resolveBiDateRange,
  type BiDataset,
} from '../../src/lib/biAnalytics.ts';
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

test('T15-01: resolveBiDateRange calculates exact windows and validates custom dates', () => {
  const fixedNow = Date.UTC(2026, 4, 15, 12, 0, 0); // 2026-05-15

  const r7 = resolveBiDateRange({ preset: '7d', nowMs: fixedNow });
  assert.ok(r7.range);
  assert.equal(r7.range.startDate, '2026-05-09');
  assert.equal(r7.range.endDate, '2026-05-15');
  assert.equal(r7.range.dayCount, 7);
  assert.equal(r7.range.prevStartDate, '2026-05-02');
  assert.equal(r7.range.prevEndDate, '2026-05-08');

  const rCustom = resolveBiDateRange({
    preset: 'custom',
    startDate: '2026-04-01',
    endDate: '2026-04-10',
    nowMs: fixedNow,
  });
  assert.ok(rCustom.range);
  assert.equal(rCustom.range.dayCount, 10);

  const badOrder = resolveBiDateRange({
    preset: 'custom',
    startDate: '2026-05-10',
    endDate: '2026-05-01',
    nowMs: fixedNow,
  });
  assert.ok(badOrder.error);

  const badFormat = resolveBiDateRange({
    preset: 'custom',
    startDate: 'not-a-date',
    endDate: '2026-05-01',
    nowMs: fixedNow,
  });
  assert.ok(badFormat.error);
});

test('T15-02: computeBiReport supports empty state, excludes demo listings, and separates GMV/revenue/profit', () => {
  const fixedNow = Date.UTC(2026, 4, 15, 12, 0, 0);
  const { range } = resolveBiDateRange({ preset: '7d', nowMs: fixedNow });
  assert.ok(range);

  // Empty marketplace state
  const emptyDataset: BiDataset = {
    orders: [],
    payments: [],
    returns: [],
    users: [],
    sellers: [],
    listings: [
      {
        id: 'demo_1',
        brand: 'Apple',
        title: 'Demo iPhone',
        priceMinor: 7990000,
        currency: 'INR',
        status: 'available',
        stockQty: 5,
        sellerId: 'demo_seller',
        sellerName: 'Demo Store',
        isDemo: true,
        createdAt: '2026-05-14T10:00:00Z',
      },
    ],
  };
  const emptyRep = computeBiReport({ dataset: emptyDataset, range });
  assert.equal(emptyRep.isEmpty, true);
  assert.equal(emptyRep.financials.gmvMinor, 0);
  assert.equal(emptyRep.financials.revenueStatus, 'TBD');
  assert.equal(emptyRep.financials.estimatedProfitMinor, null);
  assert.equal(emptyRep.kpis.activeListings, 0); // demo listing excluded!

  // Populated marketplace with previous period comparison & configured commission
  const populated: BiDataset = {
    orders: [
      {
        id: 'ord_cur_1',
        status: 'delivered',
        totalMinor: 5_000_000, // ₹50,000
        currency: 'INR',
        userId: 'u_1',
        items: [
          {
            phoneId: 'p_iphone',
            titleSnapshot: 'iPhone 15 128GB',
            unitPriceMinor: 5_000_000,
            quantity: 1,
          },
        ],
        createdAt: '2026-05-12T10:00:00Z',
      },
      {
        id: 'ord_cur_2',
        status: 'confirmed',
        totalMinor: 3_000_000, // ₹30,000
        currency: 'INR',
        userId: 'u_2',
        items: [
          {
            phoneId: 'p_samsung',
            titleSnapshot: 'Samsung Galaxy S24',
            unitPriceMinor: 3_000_000,
            quantity: 1,
          },
        ],
        createdAt: '2026-05-14T12:00:00Z',
      },
      {
        id: 'ord_prev_1',
        status: 'delivered',
        totalMinor: 4_000_000, // ₹40,000 in previous period
        currency: 'INR',
        userId: 'u_1',
        items: [
          {
            phoneId: 'p_iphone',
            titleSnapshot: 'iPhone 15 128GB',
            unitPriceMinor: 4_000_000,
            quantity: 1,
          },
        ],
        createdAt: '2026-05-04T10:00:00Z',
      },
    ],
    payments: [
      {
        id: 'pay_ref_1',
        orderId: 'ord_cur_2',
        amountMinor: 1_000_000, // ₹10,000 refunded
        currency: 'INR',
        status: 'refunded',
        createdAt: '2026-05-14T16:00:00Z',
      },
    ],
    returns: [],
    users: [
      { id: 'u_1', role: 'buyer', isActive: true, createdAt: '2026-05-01T10:00:00Z' },
      { id: 'u_2', role: 'buyer', isActive: true, createdAt: '2026-05-13T10:00:00Z' },
      { id: 'admin_1', role: 'admin', isActive: true, createdAt: '2026-05-01T00:00:00Z' },
    ],
    sellers: [
      {
        id: 'sel_1',
        displayName: 'Apex Mobile Hub',
        sellerType: 'business_seller',
        approvalStatus: 'approved',
        createdAt: '2026-05-02T10:00:00Z',
      },
    ],
    listings: [
      {
        id: 'p_iphone',
        brand: 'Apple',
        title: 'iPhone 15 128GB',
        priceMinor: 5_000_000,
        currency: 'INR',
        status: 'available',
        stockQty: 3,
        sellerId: 'sel_1',
        sellerName: 'Apex Mobile Hub',
        createdAt: '2026-05-02T12:00:00Z',
      },
      {
        id: 'p_samsung',
        brand: 'Samsung',
        title: 'Samsung Galaxy S24',
        priceMinor: 3_000_000,
        currency: 'INR',
        status: 'available',
        stockQty: 2,
        sellerId: 'sel_1',
        sellerName: 'Apex Mobile Hub',
        createdAt: '2026-05-03T12:00:00Z',
      },
    ],
  };

  const rep = computeBiReport({
    dataset: populated,
    range,
    financialConfig: {
      commissionRatePct: 10,
      costPerOrderMinor: 50_000, // ₹500 per order
      fixedCostMinor: 100_000, // ₹1,000 fixed
    },
  });

  assert.equal(rep.isEmpty, false);
  assert.equal(rep.financials.gmvMinor, 8_000_000); // ₹80,000
  assert.equal(rep.financials.prevGmvMinor, 4_000_000); // ₹40,000
  assert.equal(rep.financials.gmvDeltaPct, 100);
  assert.equal(rep.financials.grossCommissionMinor, 800_000); // 10% of ₹80k = ₹8k
  assert.equal(rep.financials.refundsMinor, 1_000_000); // ₹10k gross refund
  assert.equal(rep.financials.refundedCommissionMinor, 100_000); // 10% of ₹10k = ₹1k
  assert.equal(rep.financials.netPlatformRevenueMinor, 700_000); // ₹7k net commission
  assert.equal(rep.financials.operatingCostMinor, 200_000); // ₹1k fixed + 2*₹500
  assert.equal(rep.financials.estimatedProfitMinor, 500_000); // ₹5k operating profit
  assert.equal(rep.kpis.totalCustomers, 2); // admin excluded from customer count
  assert.equal(rep.brands[0].brand, 'Apple');
  assert.equal(rep.topSellers[0].sellerName, 'Apex Mobile Hub');

  // Anonymized AI snapshot strips PII (no user IDs / seller names)
  const snap = buildAnonymizedBiSnapshot(rep);
  const serialized = JSON.stringify(snap);
  assert.ok(!serialized.includes('u_1'));
  assert.ok(!serialized.includes('Apex Mobile Hub'));
});

test('T15-03: escapeCsvCell neutralizes formula injection and buildBiReportCsv includes required sections', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvCell('+cmd'), "'+cmd");
  assert.equal(escapeCsvCell('@evil'), "'@evil");
  assert.equal(escapeCsvCell('iPhone, 15 "Pro"'), '"iPhone, 15 ""Pro"""');

  const { range } = resolveBiDateRange({ preset: '7d', nowMs: Date.UTC(2026, 4, 15) });
  assert.ok(range);
  const rep = computeBiReport({
    dataset: { orders: [], payments: [], returns: [], users: [], sellers: [], listings: [] },
    range,
  });
  const csv = buildBiReportCsv(rep);
  assert.match(csv, /GMV \(Gross Merchandise Value\)/);
  assert.match(csv, /Net Platform Revenue/);
  assert.match(csv, /Top Smartphone Brands/);
  assert.match(csv, /Top Sellers/);
});

test('T15-04: /api/v1/admin/bi/* enforces strict RBAC (401 guest, 403 buyer/moderator, 200 admin) and fallback AI works', async () => {
  const prevGemini = process.env.GEMINI_API_KEY;
  delete process.env.GEMINI_API_KEY;

  try {
    await withServer(async (baseUrl) => {
      // Guest -> 401
      assert.equal((await fetch(`${baseUrl}/api/v1/admin/bi/metrics?preset=7d`)).status, 401);

      const buyerToken = await loginAs(baseUrl, 'buyer-bi@example.com', UserRole.BUYER);
      const modToken = await loginAs(baseUrl, 'mod-bi@example.com', UserRole.MODERATOR);
      const adminToken = await loginAs(baseUrl, 'admin-bi@example.com', UserRole.ADMIN);

      // Buyer -> 403
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/admin/bi/metrics?preset=7d`, {
            headers: { Authorization: `Bearer ${buyerToken}` },
          })
        ).status,
        403
      );

      // Moderator lacks report:read_sales -> 403
      assert.equal(
        (
          await fetch(`${baseUrl}/api/v1/admin/bi/metrics?preset=7d`, {
            headers: { Authorization: `Bearer ${modToken}` },
          })
        ).status,
        403
      );

      // Admin -> 200 metrics
      const metricsRes = await fetch(`${baseUrl}/api/v1/admin/bi/metrics?preset=30d`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      assert.equal(metricsRes.status, 200);
      const metricsBody = (await metricsRes.json()) as {
        report: { isEmpty: boolean; financials: { revenueStatus: string } };
      };
      assert.equal(metricsBody.report.isEmpty, true);
      assert.equal(metricsBody.report.financials.revenueStatus, 'TBD');

      // Admin -> 200 summary fallback (no GEMINI_API_KEY)
      const { range } = resolveBiDateRange({ preset: '30d' });
      assert.ok(range);
      const snap = buildAnonymizedBiSnapshot(
        computeBiReport({
          dataset: { orders: [], payments: [], returns: [], users: [], sellers: [], listings: [] },
          range,
        })
      );
      const sumRes = await fetch(`${baseUrl}/api/v1/admin/bi/summary`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ cadence: 'weekly', snapshot: snap }),
      });
      assert.equal(sumRes.status, 200);
      const sumBody = (await sumRes.json()) as { summary: { provider: string; cadence: string } };
      assert.equal(sumBody.summary.provider, 'deterministic_fallback');
      assert.equal(sumBody.summary.cadence, 'weekly');

      // Admin -> 200 insights fallback
      const insRes = await fetch(`${baseUrl}/api/v1/admin/bi/insights`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ snapshot: snap }),
      });
      assert.equal(insRes.status, 200);
      const insBody = (await insRes.json()) as { insights: { provider: string; trends: unknown[] } };
      assert.equal(insBody.insights.provider, 'deterministic_fallback');
      assert.ok(insBody.insights.trends.length > 0);
    });
  } finally {
    if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
  }
});

test('T15-05: buildDemoBiDataset powers non-empty BI reports across presets and labels CSV exports', () => {
  const fixedNow = Date.UTC(2026, 11, 24, 9, 0, 0);
  const demo = buildDemoBiDataset(fixedNow);

  assert.ok(demo.orders.length > 0);
  assert.ok(demo.payments.length > 0);
  assert.ok(demo.users.length > 0);
  assert.ok(demo.sellers.length > 0);
  assert.ok(demo.listings.length > 0);

  for (const preset of ['7d', '30d', 'yearly'] as const) {
    const { range } = resolveBiDateRange({ preset, nowMs: fixedNow });
    assert.ok(range);
    const rep = computeBiReport({
      dataset: demo,
      range,
      financialConfig: DEMO_BI_FINANCIAL_CONFIG,
    });
    assert.equal(rep.isEmpty, false, `Expected non-empty report for preset ${preset}`);
    assert.ok(rep.financials.gmvMinor > 0);
    assert.ok((rep.financials.grossCommissionMinor ?? 0) > 0);
    assert.ok(rep.brands.length > 0);
    assert.ok(rep.topProducts.length > 0);
    assert.ok(rep.topSellers.length > 0);

    if (preset === '30d') {
      const demoCsv = buildBiReportCsv(rep, { isDemoPreview: true });
      assert.match(demoCsv, /\[DEMO SAMPLE PREVIEW\]/);
      assert.match(demoCsv, /Data Source,Isolated Demo Preview Dataset/);
    }
  }
});
