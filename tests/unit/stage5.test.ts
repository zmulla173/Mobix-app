import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { createApp } from '../../server/app.ts';

async function withServer(run: (baseUrl: string) => Promise<void>): Promise<void> {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    server.close();
    throw new Error('Could not determine test server address');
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

test('T5-01: GET /api/v1/health returns 200 OK with safe config and security headers', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/health`);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.equal(res.headers.get('x-frame-options'), null, 'Must omit X-Frame-Options for iframe preview');
    assert.ok(res.headers.get('x-request-id'));

    const body = (await res.json()) as Record<string, unknown>;
    assert.equal(body.status, 'ok');
    assert.equal(body.service, 'mobix-api');
    assert.equal(body.paymentMode, 'test');
    assert.equal('GEMINI_API_KEY' in body, false, 'Must never expose secret values');
  });
});

test('T5-02: GET /api/v1/openapi.yaml and /api/v1/docs serve OpenAPI 3.1 contract', async () => {
  await withServer(async (baseUrl) => {
    const specRes = await fetch(`${baseUrl}/api/v1/openapi.yaml`);
    assert.equal(specRes.status, 200);
    const yaml = await specRes.text();
    assert.match(yaml, /openapi:\s*3\.1\.0/);
    assert.match(yaml, /Mobix Marketplace API/);

    const docsRes = await fetch(`${baseUrl}/api/v1/docs`);
    assert.equal(docsRes.status, 200);
    const docs = (await docsRes.json()) as { groups: unknown[] };
    assert.ok(Array.isArray(docs.groups) && docs.groups.length >= 6);
  });
});

test('T5-03: unknown API route returns structured JSON 404 with requestId', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/does-not-exist`);
    assert.equal(res.status, 404);
    const body = (await res.json()) as { code: string; requestId: string };
    assert.equal(body.code, 'NOT_FOUND');
    assert.ok(body.requestId);
  });
});

test('T5-04: notImplementedHandler helper returns structured 501 NOT_IMPLEMENTED', async () => {
  const { default: express } = await import('express');
  const { notImplementedHandler } = await import('../../server/middleware/errors.ts');
  const stubApp = express();
  stubApp.use((req, _res, next) => {
    req.requestId = 'req_test_501';
    next();
  });
  stubApp.get('/stub', notImplementedHandler('Future feature', 13));
  const srv = http.createServer(stubApp);
  await new Promise<void>((resolve) => srv.listen(0, '127.0.0.1', resolve));
  try {
    const addr = srv.address();
    if (!addr || typeof addr === 'string') throw new Error('Bad addr');
    const res = await fetch(`http://127.0.0.1:${addr.port}/stub`);
    assert.equal(res.status, 501);
    const body = (await res.json()) as { code: string; details?: { stage?: number } };
    assert.equal(body.code, 'NOT_IMPLEMENTED');
    assert.equal(body.details?.stage, 13);
  } finally {
    await new Promise<void>((resolve, reject) => srv.close((err) => (err ? reject(err) : resolve())));
  }
});

test('T5-05: payments endpoint rejects forbidden card/CVV/OTP fields immediately', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/payments/create-intent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ orderId: 'o1', cardNumber: '4111111111111111', cvv: '123' }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, 'FORBIDDEN_PAYMENT_FIELDS');
  });
});

test('T5-06: knowledge endpoint rejects internal /docs/ and traversal paths', async () => {
  await withServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/v1/knowledge/documents`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sourcePath: 'docs/architecture.md' }),
    });
    assert.equal(res.status, 400);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, 'FORBIDDEN_KNOWLEDGE_PATH');
  });
});

test('T5-07: oversized JSON payload returns 413 PAYLOAD_TOO_LARGE', async () => {
  await withServer(async (baseUrl) => {
    const huge = JSON.stringify({ blob: 'a'.repeat(1_200_000) });
    const res = await fetch(`${baseUrl}/api/v1/ai/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: huge,
    });
    assert.equal(res.status, 413);
    const body = (await res.json()) as { code: string };
    assert.equal(body.code, 'PAYLOAD_TOO_LARGE');
  });
});
