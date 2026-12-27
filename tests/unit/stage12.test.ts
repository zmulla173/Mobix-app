import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { createApp } from '../../server/app.ts';
import { auditStore } from '../../server/modules/audit/audit.store.ts';
import { authStore } from '../../server/modules/auth/auth.store.ts';
import {
  chunkText,
  isValidPineconeHost,
  knowledgeStore,
} from '../../server/modules/knowledge/knowledge.service.ts';
import { UserRole } from '../../src/types/roles.ts';

async function withServer(run: (baseUrl: string) => Promise<void>): Promise<void> {
  authStore.clear();
  auditStore.clear();
  knowledgeStore.clear();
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

test('T12-01: Pinecone host SSRF guard and text chunker behave safely', () => {
  assert.equal(isValidPineconeHost('https://mobix-abc123.svc.aped-1234.pinecone.io'), 'https://mobix-abc123.svc.aped-1234.pinecone.io');
  assert.equal(isValidPineconeHost('http://mobix.svc.pinecone.io'), null, 'HTTP must be blocked');
  assert.equal(isValidPineconeHost('https://127.0.0.1:8080'), null, 'Loopback must be blocked');
  assert.equal(isValidPineconeHost('https://169.254.169.254/latest'), null, 'Metadata IP must be blocked');
  assert.equal(isValidPineconeHost('https://evil.example.com'), null, 'Non-Pinecone host must be blocked');

  const chunks = chunkText('Paragraph one.\n\nParagraph two with details.\n\nParagraph three.', 40, 10);
  assert.ok(chunks.length >= 2);
});

test('T12-02: knowledge upload enforces admin RBAC, path isolation, and secret rejection', async () => {
  await withServer(async (baseUrl) => {
    const buyer = await loginAs(baseUrl, 'Buyer', 'kb@example.com', UserRole.BUYER);
    const admin = await loginAs(baseUrl, 'Admin', 'ka@example.com', UserRole.ADMIN);

    // Blocked internal paths return 400 immediately.
    for (const badPath of [
      'docs/architecture.md',
      'knowledge/approved/../../server/app.ts',
      'knowledge/approved/notes.json',
      '.env.example',
    ]) {
      const badRes = await fetch(`${baseUrl}/api/v1/knowledge/documents`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${admin.token}` },
        body: JSON.stringify({ title: 'Blocked', sourcePath: badPath, content: 'secret' }),
      });
      assert.equal(badRes.status, 400);
    }

    // Guest 401 and Buyer 403 on valid path.
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/knowledge/documents`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            title: 'Approved Doc',
            sourcePath: 'knowledge/approved/test.md',
            content: 'Helpful content.',
          }),
        })
      ).status,
      401
    );
    assert.equal(
      (
        await fetch(`${baseUrl}/api/v1/knowledge/documents`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${buyer.token}` },
          body: JSON.stringify({
            title: 'Approved Doc',
            sourcePath: 'knowledge/approved/test.md',
            content: 'Helpful content.',
          }),
        })
      ).status,
      403
    );

    // Reject secret-bearing content.
    const secretRes = await fetch(`${baseUrl}/api/v1/knowledge/documents`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${admin.token}` },
      body: JSON.stringify({
        title: 'Leaky Doc',
        sourcePath: 'knowledge/approved/leaky.md',
        content: 'Do not commit sk-abcdef1234567890abcd',
      }),
    });
    assert.equal(secretRes.status, 400);
    const secretBody = (await secretRes.json()) as { code: string };
    assert.equal(secretBody.code, 'SECRET_DETECTED');
  });
});

test('T12-03: mandatory RAG flow — upload sample doc, confirm embedding, answer in-scope with citation, abstain out-of-scope', async () => {
  const prevOpenAi = process.env.OPENAI_API_KEY;
  const prevGemini = process.env.GEMINI_API_KEY;
  const prevPinecone = process.env.PINECONE_API_KEY;
  delete process.env.OPENAI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.PINECONE_API_KEY;

  try {
    await withServer(async (baseUrl) => {
      const admin = await loginAs(baseUrl, 'Admin', 'rag@example.com', UserRole.ADMIN);
      const sampleContent = fs.readFileSync(
        path.resolve('knowledge/approved/sample-buyer-guide.md'),
        'utf8'
      );

      // 1. Upload sample approved document.
      const uploadRes = await fetch(`${baseUrl}/api/v1/knowledge/documents`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${admin.token}` },
        body: JSON.stringify({
          title: 'Mobix Sample Approved Help Guide',
          sourcePath: 'knowledge/approved/sample-buyer-guide.md',
          content: sampleContent,
        }),
      });
      assert.equal(uploadRes.status, 201);
      const uploaded = (await uploadRes.json()) as {
        document: { id: string; status: string; chunkCount: number };
        embedding: { chunkCount: number; dimensions: number; provider: string; vectorBackend: string };
      };
      assert.equal(uploaded.document.status, 'indexed');
      assert.ok(uploaded.embedding.chunkCount >= 1);
      assert.equal(uploaded.embedding.dimensions, 128);

      // 2. Confirm embeddings are actually stored.
      const storedChunks = knowledgeStore.getChunksForDocument(uploaded.document.id);
      assert.equal(storedChunks.length, uploaded.embedding.chunkCount);
      assert.equal(storedChunks[0].vector.length, 128);

      // 3. Ask an IN-SCOPE question via /api/v1/ai/chat -> grounded excerpt + citation.
      const inScopeRes = await fetch(`${baseUrl}/api/v1/ai/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: 'What does the sample unboxing checklist remind buyers to inspect?',
        }),
      });
      assert.equal(inScopeRes.status, 200);
      const inScope = (await inScopeRes.json()) as {
        message: {
          content: string;
          citations: Array<{ documentTitle: string; sourcePath: string }>;
        };
      };
      assert.match(inScope.message.content, /unboxing checklist/i);
      assert.match(inScope.message.content, /battery readout/i);
      assert.ok(inScope.message.citations.length >= 1);
      assert.equal(inScope.message.citations[0].sourcePath, 'knowledge/approved/sample-buyer-guide.md');

      // 4. Ask an OUT-OF-SCOPE question -> must refuse with website-only notice and zero citations.
      const outScopeRes = await fetch(`${baseUrl}/api/v1/ai/chat`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          message: 'What is the airline checked baggage allowance for flights to Paris?',
        }),
      });
      assert.equal(outScopeRes.status, 200);
      const outScope = (await outScopeRes.json()) as {
        message: { content: string; citations: unknown[] };
      };
      assert.equal(
        outScope.message.content,
        "I'm here to assist you with information related to this website only. Please feel free to ask me anything about our website, products, or services."
      );
      assert.equal(outScope.message.citations.length, 0);

      // 5. Delete document -> subsequent search abstains.
      const delRes = await fetch(`${baseUrl}/api/v1/knowledge/documents/${uploaded.document.id}`, {
        method: 'DELETE',
        headers: { authorization: `Bearer ${admin.token}` },
      });
      assert.equal(delRes.status, 200);

      const afterDelRes = await fetch(`${baseUrl}/api/v1/knowledge/search`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: 'unboxing checklist battery readout' }),
      });
      const afterDel = (await afterDelRes.json()) as { abstained: boolean; hits: unknown[] };
      assert.equal(afterDel.abstained, true);
      assert.equal(afterDel.hits.length, 0);
    });
  } finally {
    if (prevOpenAi !== undefined) process.env.OPENAI_API_KEY = prevOpenAi;
    if (prevGemini !== undefined) process.env.GEMINI_API_KEY = prevGemini;
    if (prevPinecone !== undefined) process.env.PINECONE_API_KEY = prevPinecone;
  }
});
