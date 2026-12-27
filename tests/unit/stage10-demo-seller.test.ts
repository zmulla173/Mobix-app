import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';
import { createApp } from '../../server/app.ts';
import { authStore } from '../../server/modules/auth/auth.store.ts';
import { issueSessionToken } from '../../server/modules/auth/token.ts';
import { UserRole } from '../../src/types/roles.ts';

// Minimal valid 1x1 PNG binary
const TINY_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const TINY_PNG_DATA_URL = `data:image/png;base64,${TINY_PNG_BASE64}`;

let baseUrl = '';
let tempDir = '';
let closeServer: () => Promise<void> = async () => {};

before(async () => {
  tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mobix-demo-test-'));
  process.env.DEMO_STORE_FILE = path.join(tempDir, 'demo-store.json');
  process.env.DEMO_UPLOADS_DIR = path.join(tempDir, 'demo-uploads');
  process.env.DEMO_MODE = 'true';

  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
  closeServer = () =>
    new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
});

after(async () => {
  await closeServer();
  delete process.env.DEMO_STORE_FILE;
  delete process.env.DEMO_UPLOADS_DIR;
  if (tempDir && fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('T10-01: Full no-auth demo seller flow (create profile, upload image, add, view, edit, delete, tamper block)', async () => {
  // 1. Check demo status
  const statusResp = await fetch(`${baseUrl}/api/v1/demo/status`);
  assert.equal(statusResp.status, 200);
  const statusData = (await statusResp.json()) as { demoModeEnabled: boolean; listingCount: number };
  assert.equal(statusData.demoModeEnabled, true);
  assert.ok(statusData.listingCount >= 10);

  // 2. Create demo seller profile without authentication
  const createSellerResp = await fetch(`${baseUrl}/api/v1/demo/sellers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sellerName: 'Test Demo Shop',
      phoneNumber: '+91 9876543210',
      email: 'shop@example.com',
      location: 'Mumbai, Maharashtra',
      sellerType: 'business',
    }),
  });
  assert.equal(createSellerResp.status, 201);
  const createdSeller = (await createSellerResp.json()) as {
    seller: { id: string; sellerName: string; isDemo: boolean; email: string; phoneNumber: string };
    ownerToken: string;
  };
  assert.equal(createdSeller.seller.isDemo, true);
  assert.ok(createdSeller.ownerToken.startsWith('dtok_'));

  // Public seller read MUST hide private phone/email
  const publicSellerResp = await fetch(`${baseUrl}/api/v1/demo/sellers/${createdSeller.seller.id}`);
  assert.equal(publicSellerResp.status, 200);
  const publicSellerJson = (await publicSellerResp.json()) as {
    seller: Record<string, unknown>;
    isOwner: boolean;
  };
  assert.equal(publicSellerJson.isOwner, false);
  assert.equal(publicSellerJson.seller.email, undefined);
  assert.equal(publicSellerJson.seller.phoneNumber, undefined);

  // 3. Reject invalid/spoofed image upload
  const badUploadResp = await fetch(`${baseUrl}/api/v1/demo/uploads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl: `data:image/png;base64,${Buffer.from('not-a-png').toString('base64')}` }),
  });
  assert.equal(badUploadResp.status, 400);

  // Upload valid PNG image
  const uploadResp = await fetch(`${baseUrl}/api/v1/demo/uploads`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl: TINY_PNG_DATA_URL, fileName: 'demo-phone.png' }),
  });
  assert.equal(uploadResp.status, 201);
  const uploadJson = (await uploadResp.json()) as { url: string; mimeType: string };
  assert.equal(uploadJson.mimeType, 'image/png');
  assert.ok(uploadJson.url.startsWith('/api/v1/demo/uploads/'));

  // Fetch uploaded image back cleanly
  const imgResp = await fetch(`${baseUrl}${uploadJson.url}`);
  assert.equal(imgResp.status, 200);
  assert.equal(imgResp.headers.get('content-type'), 'image/png');

  // 4. Add smartphone listing under the demo seller profile
  const createListingResp = await fetch(`${baseUrl}/api/v1/demo/listings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-demo-seller-token': createdSeller.ownerToken,
    },
    body: JSON.stringify({
      demoSellerId: createdSeller.seller.id,
      brand: 'OnePlus',
      model: 'OnePlus 13R',
      ramGb: 12,
      storageGb: 256,
      color: 'Obsidian',
      listingType: 'new',
      conditionGrade: 'mint',
      priceInr: 42999,
      sellerLocation: 'Mumbai, Maharashtra',
      imageUrl: uploadJson.url,
      mediaUrls: [uploadJson.url],
    }),
  });
  assert.equal(createListingResp.status, 201);
  const { listing } = (await createListingResp.json()) as {
    listing: { id: string; isDemo: boolean; sellerName: string; priceInr: number; imageUrl: string };
  };
  assert.equal(listing.isDemo, true);
  assert.ok(listing.sellerName.includes('DEMO'));
  assert.equal(listing.imageUrl, uploadJson.url);

  // 5. Verify listing appears on public marketplace
  const listResp = await fetch(`${baseUrl}/api/v1/demo/listings`);
  assert.equal(listResp.status, 200);
  const listJson = (await listResp.json()) as { items: Array<{ id: string }> };
  assert.ok(listJson.items.some((item) => item.id === listing.id));

  // 6. Block unauthorized edit/delete from another visitor
  const tamperResp = await fetch(`${baseUrl}/api/v1/demo/listings/${listing.id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'x-demo-seller-token': 'dtok_wrong' },
    body: JSON.stringify({ priceInr: 100 }),
  });
  assert.equal(tamperResp.status, 403);

  // 7. Edit listing with valid owner token
  const editResp = await fetch(`${baseUrl}/api/v1/demo/listings/${listing.id}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      'x-demo-seller-token': createdSeller.ownerToken,
    },
    body: JSON.stringify({ priceInr: 39999 }),
  });
  assert.equal(editResp.status, 200);
  const edited = (await editResp.json()) as { listing: { priceInr: number } };
  assert.equal(edited.listing.priceInr, 39999);

  // 8. Delete listing with valid owner token
  const delResp = await fetch(`${baseUrl}/api/v1/demo/listings/${listing.id}`, {
    method: 'DELETE',
    headers: { 'x-demo-seller-token': createdSeller.ownerToken },
  });
  assert.equal(delResp.status, 200);

  const afterDelResp = await fetch(`${baseUrl}/api/v1/demo/listings`);
  const afterDelJson = (await afterDelResp.json()) as { items: Array<{ id: string }> };
  assert.ok(!afterDelJson.items.some((item) => item.id === listing.id));
});

test('T10-02: Admin DEMO_MODE disable blocks unauthenticated demo writes and reset clears demo data safely', async () => {
  // Unauthenticated admin routes must reject
  const unauthResp = await fetch(`${baseUrl}/api/v1/demo/admin/overview`);
  assert.equal(unauthResp.status, 401);

  const adminUser = authStore.createUser({
    fullName: 'Demo Admin Tester',
    email: `admin-demo-${Date.now()}@example.com`,
    password: 'StrongAdminPassword123!',
    role: UserRole.ADMIN,
    countryCode: 'IN',
    locale: 'en-IN',
    consentAt: new Date().toISOString(),
  });
  const { token: adminToken } = issueSessionToken({ userId: adminUser.id, role: UserRole.ADMIN });

  // Disable DEMO_MODE
  const offResp = await fetch(`${baseUrl}/api/v1/demo/admin/settings`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ demoModeEnabled: false }),
  });
  assert.equal(offResp.status, 200);

  // Public listings return empty when DEMO_MODE disabled
  const hiddenListResp = await fetch(`${baseUrl}/api/v1/demo/listings`);
  const hiddenListJson = (await hiddenListResp.json()) as { demoModeEnabled: boolean; items: unknown[] };
  assert.equal(hiddenListJson.demoModeEnabled, false);
  assert.equal(hiddenListJson.items.length, 0);

  // Creating a demo seller must fail with 403 DEMO_MODE_DISABLED
  const blockedSellerResp = await fetch(`${baseUrl}/api/v1/demo/sellers`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      sellerName: 'Blocked Seller',
      location: 'Delhi',
      sellerType: 'individual',
    }),
  });
  assert.equal(blockedSellerResp.status, 403);

  // Re-enable DEMO_MODE and reset demo store
  await fetch(`${baseUrl}/api/v1/demo/admin/settings`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ demoModeEnabled: true }),
  });

  const resetResp = await fetch(`${baseUrl}/api/v1/demo/admin/reset`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(resetResp.status, 200);
  const resetJson = (await resetResp.json()) as { reset: boolean; listingCount: number; deletedSellers: number };
  assert.equal(resetJson.reset, true);
  assert.ok(resetJson.listingCount >= 10);
  assert.ok(resetJson.deletedSellers >= 1);
});
