import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import express from 'express';
import { createApp } from '../../server/app.ts';
import { createRateLimiter } from '../../server/middleware/rateLimit.ts';
import { errorHandler } from '../../server/middleware/errors.ts';
import { auditStore } from '../../server/modules/audit/audit.store.ts';
import { authStore, hashPassword, verifyPassword } from '../../server/modules/auth/auth.store.ts';
import { issueSessionToken, verifySessionToken } from '../../server/modules/auth/token.ts';
import { UserRole } from '../../src/types/roles.ts';

async function withCleanServer(run: (baseUrl: string) => Promise<void>): Promise<void> {
  authStore.clear();
  auditStore.clear();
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

test('T6-01: scrypt password hashing uses random salt and rejects wrong password', () => {
  const first = hashPassword('MySecurePass1!');
  const second = hashPassword('MySecurePass1!');
  assert.notEqual(first.salt, second.salt);
  assert.notEqual(first.hash, second.hash);
  assert.equal(verifyPassword('MySecurePass1!', first.hash, first.salt), true);
  assert.equal(verifyPassword('WrongPass1!', first.hash, first.salt), false);
});

test('T6-02: tampered and expired session tokens are rejected', () => {
  const { token } = issueSessionToken({ userId: 'u1', role: UserRole.BUYER, ttlSeconds: 60 });
  assert.ok(verifySessionToken(token));
  assert.equal(verifySessionToken(`${token}x`), null);

  const expired = issueSessionToken({ userId: 'u1', role: UserRole.BUYER, ttlSeconds: -5 });
  assert.equal(verifySessionToken(expired.token), null);
});

test('T6-03: register enforces DPDP consent, blocks role escalation, and hides hashes', async () => {
  await withCleanServer(async (baseUrl) => {
    const noConsent = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Rohan Das',
        email: 'rohan@example.com',
        password: 'StrongPassword1',
        consentAccepted: false,
      }),
    });
    assert.equal(noConsent.status, 400);

    const regRes = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Rohan Das',
        email: 'rohan@example.com',
        password: 'StrongPassword1',
        consentAccepted: true,
        role: 'super_admin', // Privilege escalation attempt must be ignored.
      }),
    });
    assert.equal(regRes.status, 201);
    const data = (await regRes.json()) as { user: Record<string, unknown>; token: string };
    assert.equal(data.user.role, UserRole.BUYER);
    assert.equal('passwordHash' in data.user, false);
    assert.equal('passwordSalt' in data.user, false);

    // Buyer denied admin routes.
    const maintRes = await fetch(`${baseUrl}/api/v1/admin/maintenance`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${data.token}`,
      },
      body: JSON.stringify({ isActive: true }),
    });
    assert.equal(maintRes.status, 403);

    // Logout revokes token immediately.
    const logoutRes = await fetch(`${baseUrl}/api/v1/auth/logout`, {
      method: 'POST',
      headers: { authorization: `Bearer ${data.token}` },
    });
    assert.equal(logoutRes.status, 200);

    const meAfter = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { authorization: `Bearer ${data.token}` },
    });
    assert.equal(meAfter.status, 401);
  });
});

test('T6-04: one-time admin bootstrap, KYC upgrade, maintenance toggle & audit log safety', async () => {
  const prevPasscode = process.env.MOBIX_ADMIN_BOOTSTRAP_PASSCODE;
  const testPasscode = 'mobix_test_bootstrap_passcode_2026_secure';
  process.env.MOBIX_ADMIN_BOOTSTRAP_PASSCODE = testPasscode;
  try {
    await withCleanServer(async (baseUrl) => {
      const boot1 = await fetch(`${baseUrl}/api/v1/auth/bootstrap-admin`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Mobix Owner',
          email: 'owner@example.com',
          password: 'OwnerPassword123',
          consentAccepted: true,
          passcode: testPasscode,
        }),
      });
      assert.equal(boot1.status, 201);
      const { token: adminToken } = (await boot1.json()) as { token: string };

      // Second bootstrap attempt is permanently locked.
      const boot2 = await fetch(`${baseUrl}/api/v1/auth/bootstrap-admin`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fullName: 'Attacker',
          email: 'evil@example.com',
          password: 'EvilPassword123',
          consentAccepted: true,
          passcode: testPasscode,
        }),
      });
      assert.equal(boot2.status, 403);

    // Register buyer & submit business KYC.
    const buyerReg = await fetch(`${baseUrl}/api/v1/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Priya Store',
        email: 'priya@example.com',
        password: 'SellerPassword123',
        consentAccepted: true,
      }),
    });
    const { token: buyerToken } = (await buyerReg.json()) as { token: string };

    const kycRes = await fetch(`${baseUrl}/api/v1/sellers/verification`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${buyerToken}`,
      },
      body: JSON.stringify({ sellerType: 'business', businessName: 'Priya Mobiles' }),
    });
    assert.equal(kycRes.status, 201);
    const { verification } = (await kycRes.json()) as { verification: { id: string } };

    // Admin approves KYC -> buyer automatically upgraded to business_seller.
    const decideRes = await fetch(`${baseUrl}/api/v1/admin/verifications/${verification.id}/decision`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ decision: 'verified' }),
    });
    assert.equal(decideRes.status, 200);

    const meRes = await fetch(`${baseUrl}/api/v1/auth/me`, {
      headers: { authorization: `Bearer ${buyerToken}` },
    });
    const meData = (await meRes.json()) as { user: { role: string } };
    assert.equal(meData.user.role, UserRole.BUSINESS_SELLER);

    // Toggle maintenance mode (F14).
    const maintSet = await fetch(`${baseUrl}/api/v1/admin/maintenance`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ isActive: true, developerId: 'dev_01' }),
    });
    assert.equal(maintSet.status, 200);

    const maintStatus = await fetch(`${baseUrl}/api/v1/maintenance/status`);
    const maintJson = (await maintStatus.json()) as { isActive: boolean };
    assert.equal(maintJson.isActive, true);

    // Audit log contains entries and zero plaintext passwords/tokens.
    const auditRes = await fetch(`${baseUrl}/api/v1/admin/audit-logs`, {
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(auditRes.status, 200);
    const auditText = await auditRes.text();
    assert.doesNotMatch(auditText, /OwnerPassword123|SellerPassword123/);
    assert.doesNotMatch(auditText, new RegExp(adminToken.slice(0, 16)));
  });
  } finally {
    if (prevPasscode === undefined) {
      delete process.env.MOBIX_ADMIN_BOOTSTRAP_PASSCODE;
    } else {
      process.env.MOBIX_ADMIN_BOOTSTRAP_PASSCODE = prevPasscode;
    }
  }
});

test('T6-05: rate limiter returns 429 TOO_MANY_REQUESTS when limit exceeded', async () => {
  const miniApp = express();
  miniApp.get(
    '/limited',
    createRateLimiter({ windowMs: 10_000, maxRequests: 2, keyPrefix: 'test' }),
    (_req, res) => res.json({ ok: true })
  );
  miniApp.use(errorHandler);

  const server = http.createServer(miniApp);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Could not bind mini server');
  }
  const baseUrl = `http://127.0.0.1:${address.port}`;
  try {
    assert.equal((await fetch(`${baseUrl}/limited`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/limited`)).status, 200);
    assert.equal((await fetch(`${baseUrl}/limited`)).status, 429);
  } finally {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
});
