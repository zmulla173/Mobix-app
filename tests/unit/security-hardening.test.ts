import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../../server/app.ts';
import { assertProductionSecretsConfigured, loadServerConfig } from '../../server/config/env.ts';
import { generateAiReply } from '../../server/modules/ai/ai.provider.ts';
import { auditStore } from '../../server/modules/audit/audit.store.ts';
import { authStore } from '../../server/modules/auth/auth.store.ts';
import { issueSessionToken } from '../../server/modules/auth/token.ts';
import { computePaymentSignature } from '../../server/modules/cart-orders/orders.store.ts';
import { catalogStore } from '../../server/modules/catalog/catalog.store.ts';
import { demoStore, MAX_DEMO_UPLOAD_FILES } from '../../server/modules/demo/demo.store.ts';
import { UserRole } from '../../src/types/roles.ts';

async function withServer(run: (baseUrl: string) => Promise<void>): Promise<void> {
  authStore.clear();
  auditStore.clear();
  catalogStore.reset();
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Could not bind test server');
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

function makeTinyPngDataUrl(): string {
  // Minimal 1x1 PNG header + bytes valid for detectImageMimeFromMagicBytes (>= 12 bytes)
  const buf = Buffer.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  ]);
  return `data:image/png;base64,${buf.toString('base64')}`;
}

test('SEC-01: production secrets and token/payment signing fail closed when unconfigured', () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevSession = process.env.SESSION_SECRET;
  const prevPaymentMode = process.env.MOBIX_PAYMENT_MODE;
  const prevRazorpay = process.env.RAZORPAY_KEY_SECRET;

  try {
    process.env.NODE_ENV = 'production';
    delete process.env.SESSION_SECRET;
    delete process.env.MOBIX_PAYMENT_MODE;
    delete process.env.RAZORPAY_KEY_SECRET;

    const prodConfig = loadServerConfig();
    assert.equal(prodConfig.isProduction, true);
    assert.equal(prodConfig.demoModeEnvEnabled, false);

    assert.throws(() => assertProductionSecretsConfigured(prodConfig), /SESSION_SECRET/);
    assert.throws(
      () => issueSessionToken({ userId: 'u_prod', role: UserRole.BUYER }),
      /SESSION_SECRET/
    );

    process.env.SESSION_SECRET = 'a'.repeat(32);
    assert.doesNotThrow(() => assertProductionSecretsConfigured(prodConfig));

    process.env.MOBIX_PAYMENT_MODE = 'live';
    const liveConfig = loadServerConfig();
    assert.throws(() => assertProductionSecretsConfigured(liveConfig), /RAZORPAY_KEY_SECRET/);
    assert.throws(() => computePaymentSignature('order_1', 'pay_1'), /RAZORPAY_KEY_SECRET/);

    process.env.RAZORPAY_KEY_SECRET = 'r'.repeat(16);
    assert.doesNotThrow(() => assertProductionSecretsConfigured(liveConfig));
    assert.ok(computePaymentSignature('order_1', 'pay_1').length === 64);
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevSession === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSession;
    if (prevPaymentMode === undefined) delete process.env.MOBIX_PAYMENT_MODE;
    else process.env.MOBIX_PAYMENT_MODE = prevPaymentMode;
    if (prevRazorpay === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = prevRazorpay;
  }
});

test('SEC-02: admin bootstrap fails closed in production and validates passcode in non-prod', async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  const prevPasscode = process.env.MOBIX_ADMIN_BOOTSTRAP_PASSCODE;
  const prevSession = process.env.SESSION_SECRET;

  try {
    await withServer(async (baseUrl) => {
      // Unset passcode -> 403
      delete process.env.MOBIX_ADMIN_BOOTSTRAP_PASSCODE;
      const unsetRes = await fetch(`${baseUrl}/api/v1/auth/bootstrap-admin`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Owner',
          email: 'owner@example.com',
          password: 'OwnerPassword123',
          consentAccepted: true,
        }),
      });
      assert.equal(unsetRes.status, 403);
      const unsetJson = (await unsetRes.json()) as { code: string };
      assert.equal(unsetJson.code, 'BOOTSTRAP_PASSCODE_UNCONFIGURED');

      // Wrong passcode -> 403
      process.env.MOBIX_ADMIN_BOOTSTRAP_PASSCODE = 'correct_bootstrap_passcode_2026';
      const wrongRes = await fetch(`${baseUrl}/api/v1/auth/bootstrap-admin`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Owner',
          email: 'owner@example.com',
          password: 'OwnerPassword123',
          consentAccepted: true,
          passcode: 'wrong_passcode_value_here_12345',
        }),
      });
      assert.equal(wrongRes.status, 403);
      const wrongJson = (await wrongRes.json()) as { code: string };
      assert.equal(wrongJson.code, 'INVALID_PASSCODE');

      // Production disables route completely -> 403
      process.env.NODE_ENV = 'production';
      process.env.SESSION_SECRET = 'p'.repeat(32);
      const prodRes = await fetch(`${baseUrl}/api/v1/auth/bootstrap-admin`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Owner',
          email: 'owner@example.com',
          password: 'OwnerPassword123',
          consentAccepted: true,
          passcode: 'correct_bootstrap_passcode_2026',
        }),
      });
      assert.equal(prodRes.status, 403);
      const prodJson = (await prodRes.json()) as { code: string };
      assert.equal(prodJson.code, 'BOOTSTRAP_DISABLED_IN_PRODUCTION');
    });
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevPasscode === undefined) delete process.env.MOBIX_ADMIN_BOOTSTRAP_PASSCODE;
    else process.env.MOBIX_ADMIN_BOOTSTRAP_PASSCODE = prevPasscode;
    if (prevSession === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSession;
  }
});

test('SEC-03: demo mode defaults disabled in production, enforces upload cap eviction, and rate-limits knowledge/demo writes', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobix-sec-demo-'));
  const prevStoreFile = process.env.DEMO_STORE_FILE;
  const prevUploadsDir = process.env.DEMO_UPLOADS_DIR;
  const prevNodeEnv = process.env.NODE_ENV;
  const prevDemoMode = process.env.DEMO_MODE;

  try {
    process.env.DEMO_STORE_FILE = path.join(tmpDir, 'demo-store.json');
    process.env.DEMO_UPLOADS_DIR = path.join(tmpDir, 'uploads');
    delete process.env.DEMO_MODE;

    // Production defaults demo mode OFF even if no store file exists yet
    process.env.NODE_ENV = 'production';
    assert.equal(demoStore.isDemoModeEnabled(), false);
    assert.equal(demoStore.getStatus().demoModeEnabled, false);

    // Non-production allows uploads with bounded eviction at MAX_DEMO_UPLOAD_FILES
    process.env.NODE_ENV = 'test';
    const pngDataUrl = makeTinyPngDataUrl();
    for (let i = 0; i < MAX_DEMO_UPLOAD_FILES + 3; i += 1) {
      demoStore.saveUploadedImage(pngDataUrl);
    }
    const storedFiles = fs.readdirSync(process.env.DEMO_UPLOADS_DIR);
    assert.equal(storedFiles.length, MAX_DEMO_UPLOAD_FILES);

    // Rate limiting check on /api/v1/knowledge/search (limit = 30 req/60s)
    await withServer(async (baseUrl) => {
      let saw429 = false;
      for (let i = 0; i < 35; i += 1) {
        const res = await fetch(`${baseUrl}/api/v1/knowledge/search`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query: 'Mobix' }),
        });
        if (res.status === 429) {
          saw429 = true;
          break;
        }
      }
      assert.equal(saw429, true);
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevStoreFile === undefined) delete process.env.DEMO_STORE_FILE;
    else process.env.DEMO_STORE_FILE = prevStoreFile;
    if (prevUploadsDir === undefined) delete process.env.DEMO_UPLOADS_DIR;
    else process.env.DEMO_UPLOADS_DIR = prevUploadsDir;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevDemoMode === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = prevDemoMode;
  }
});

test('SEC-04: AI chat ignores untrusted catalogSnapshot and invalidates cache on price change of equal-length catalog', async () => {
  await withServer(async (baseUrl) => {
    const spoofRes = await fetch(`${baseUrl}/api/v1/ai/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        message: 'Show me iPhone options under 20000',
        catalogSnapshot: [
          {
            id: 'spoofed_1',
            slug: 'spoofed-iphone',
            brand: 'Apple',
            model: 'iPhone 16 Pro Max',
            title: 'Spoofed Cheap iPhone 16 Pro Max',
            listingType: 'new',
            conditionGrade: 'mint',
            ramGb: 8,
            storageGb: 256,
            color: 'Black',
            specs: {},
            battery: { healthPct: 100, source: 'manufacturer_diagnostic', verifiedAt: null },
            warranty: { durationMonths: 12, provider: 'manufacturer', summary: 'Official' },
            price: { amountMinor: 99900, currency: 'INR' },
            countryCode: 'IN',
            stockQty: 5,
            status: 'available',
            seller: { id: 'attacker', displayName: 'Spoof', sellerType: 'individual', isVerified: true },
            sellerId: 'attacker',
            media: [],
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          },
        ],
      }),
    });
    assert.equal(spoofRes.status, 200);
    const spoofJson = (await spoofRes.json()) as {
      message: { content: string; phones: Array<{ id: string }> };
    };
    assert.equal(
      spoofJson.message.phones.some((p) => p.id === 'spoofed_1'),
      false
    );
    assert.doesNotMatch(spoofJson.message.content, /Spoofed Cheap iPhone/i);
  });

  // Verify replyCache distinguishes catalogs of identical length with modified price
  catalogStore.reset();
  const available = catalogStore.listAvailable();
  const target = available[0];
  assert.ok(target);
  const firstReply = await generateAiReply({
    message: `What is the price of ${target.title}?`,
    user: null,
    language: 'en',
  });
  const updatedPriceMinor = target.price.amountMinor + 100000;
  catalogStore.update(target.id, {
    price: { amountMinor: updatedPriceMinor, currency: target.price.currency },
  });
  const secondReply = await generateAiReply({
    message: `What is the price of ${target.title}?`,
    user: null,
    language: 'en',
  });
  assert.notEqual(
    secondReply.phones[0]?.price.amountMinor,
    firstReply.phones[0]?.price.amountMinor
  );
  assert.equal(secondReply.phones[0]?.price.amountMinor, updatedPriceMinor);
  catalogStore.reset();
});

test('SEC-05: trade-in sell-requests reject plaintext http:// photoUrls and allow https:// or relative paths', async () => {
  await withServer(async (baseUrl) => {
    const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Seller User',
        email: 'seller.sec@example.com',
        password: 'StrongPassword1',
        consentAccepted: true,
      }),
    });
    assert.equal(regRes.status, 201);
    const { token } = (await regRes.json()) as { token: string };

    const httpRes = await fetch(`${baseUrl}/api/v1/sell-requests`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        brand: 'Apple',
        model: 'iPhone 14',
        ramGb: 6,
        storageGb: 128,
        expectedPriceInr: 42000,
        photoUrls: ['http://insecure.example.com/phone.jpg'],
      }),
    });
    assert.equal(httpRes.status, 400);
    const httpJson = (await httpRes.json()) as { code: string };
    assert.equal(httpJson.code, 'INVALID_PHOTO_URL');

    const httpsRes = await fetch(`${baseUrl}/api/v1/sell-requests`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        brand: 'Apple',
        model: 'iPhone 14',
        ramGb: 6,
        storageGb: 128,
        expectedPriceInr: 42000,
        photoUrls: ['https://cdn.example.com/phone.jpg', '/uploads/phone-2.jpg'],
      }),
    });
    assert.equal(httpsRes.status, 201);
  });
});

test('SEC-06: HSTS enabled only in production (X-Frame-Options omitted), payments & bootstrap rate-limited', async () => {
  const prevNodeEnv = process.env.NODE_ENV;
  try {
    await withServer(async (baseUrl) => {
      // Non-production omits HSTS and X-Frame-Options
      process.env.NODE_ENV = 'test';
      const devRes = await fetch(`${baseUrl}/api/v1/health`);
      assert.equal(devRes.headers.get('strict-transport-security'), null);
      assert.equal(devRes.headers.get('x-frame-options'), null);

      // Production sets HSTS while still omitting X-Frame-Options for iframe preview
      process.env.NODE_ENV = 'production';
      const prodRes = await fetch(`${baseUrl}/api/v1/health`);
      assert.equal(
        prodRes.headers.get('strict-transport-security'),
        'max-age=31536000; includeSubDomains'
      );
      assert.equal(prodRes.headers.get('x-frame-options'), null);

      // Payments route rate-limits at 20 req/min
      let sawPayment429 = false;
      for (let i = 0; i < 25; i += 1) {
        const res = await fetch(`${baseUrl}/api/v1/payments/create-intent`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ orderId: 'ord_missing' }),
        });
        if (res.status === 429) {
          sawPayment429 = true;
          break;
        }
      }
      assert.equal(sawPayment429, true);

      // Bootstrap admin route rate-limits tightly at 5 req/min
      let sawBootstrap429 = false;
      for (let i = 0; i < 8; i += 1) {
        const res = await fetch(`${baseUrl}/api/v1/auth/bootstrap-admin`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({}),
        });
        if (res.status === 429) {
          sawBootstrap429 = true;
          break;
        }
      }
      assert.equal(sawBootstrap429, true);
    });
  } finally {
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
  }
});

test('SEC-07: demo image URL filter rejects credentialed/unsafe URLs; rules enforce isSafeUrl; demo token uses sessionStorage', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobix-sec-url-'));
  const prevStoreFile = process.env.DEMO_STORE_FILE;
  const prevUploadsDir = process.env.DEMO_UPLOADS_DIR;
  const prevNodeEnv = process.env.NODE_ENV;
  const prevDemoMode = process.env.DEMO_MODE;

  try {
    process.env.DEMO_STORE_FILE = path.join(tmpDir, 'demo-store.json');
    process.env.DEMO_UPLOADS_DIR = path.join(tmpDir, 'uploads');
    process.env.NODE_ENV = 'test';
    process.env.DEMO_MODE = 'true';

    await withServer(async (baseUrl) => {
      const sellerRes = await fetch(`${baseUrl}/api/v1/demo/sellers`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          sellerName: 'URL Guard Tester',
          location: 'Pune',
          sellerType: 'individual',
        }),
      });
      assert.equal(sellerRes.status, 201);
      const { seller, ownerToken } = (await sellerRes.json()) as {
        seller: { id: string };
        ownerToken: string;
      };

      const listingRes = await fetch(`${baseUrl}/api/v1/demo/listings`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-demo-seller-token': ownerToken,
        },
        body: JSON.stringify({
          demoSellerId: seller.id,
          brand: 'Apple',
          model: 'iPhone 15',
          ramGb: 6,
          storageGb: 128,
          priceInr: 55000,
          imageUrl: 'https://user:pass@evil.example.com/ph.jpg',
          mediaUrls: [
            'https://user:pass@evil.example.com/ph.jpg',
            'https://bad host/ph.jpg',
            'https://cdn.example.com/ok.jpg',
          ],
        }),
      });
      assert.equal(listingRes.status, 201);
      const { listing } = (await listingRes.json()) as {
        listing: { imageUrl: string; mediaUrls: string[] };
      };
      assert.equal(listing.imageUrl, 'https://cdn.example.com/ok.jpg');
      assert.deepEqual(listing.mediaUrls, ['https://cdn.example.com/ok.jpg']);

      const traversalRes = await fetch(`${baseUrl}/api/v1/demo/uploads/..%2Fsecret.png`);
      assert.equal(traversalRes.status, 400);
    });
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
    if (prevStoreFile === undefined) delete process.env.DEMO_STORE_FILE;
    else process.env.DEMO_STORE_FILE = prevStoreFile;
    if (prevUploadsDir === undefined) delete process.env.DEMO_UPLOADS_DIR;
    else process.env.DEMO_UPLOADS_DIR = prevUploadsDir;
    if (prevNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevNodeEnv;
    if (prevDemoMode === undefined) delete process.env.DEMO_MODE;
    else process.env.DEMO_MODE = prevDemoMode;
  }

  const rules = fs.readFileSync(path.resolve('firestore.rules'), 'utf8');
  assert.match(rules, /function isSafeUrl\(url, maxLen\)/);
  assert.match(rules, /isSafeUrl\(data\.media\[0\]\.url, 512\)/);
  assert.match(rules, /isSafeUrl\(data\.targetUrl, 256\)/);
  assert.match(rules, /isOptionalSafeUrl\(data, 'photoUrl', 512\)/);
  assert.match(rules, /isOptionalSafeUrl\(data, 'imageUrl', 512\)/);

  const demoSvc = fs.readFileSync(path.resolve('src/services/demoSellerService.ts'), 'utf8');
  assert.match(demoSvc, /window\.sessionStorage\.getItem\(SESSION_STORAGE_KEY\)/);
  assert.doesNotMatch(demoSvc, /window\.localStorage/);
});

