import crypto from 'node:crypto';
import type { KnowledgeDocument } from '../../../src/types/domain.ts';

export interface KnowledgeChunkRecord {
  id: string;
  docId: string;
  title: string;
  sourcePath: string;
  chunkIndex: number;
  text: string;
  vector: number[];
}

export interface KnowledgeSearchHit {
  docId: string;
  title: string;
  sourcePath: string;
  chunkIndex: number;
  text: string;
  score: number;
}

export interface KnowledgeSearchResult {
  hits: KnowledgeSearchHit[];
  abstained: boolean;
  threshold: number;
  embeddingProvider: 'openai' | 'local_fallback';
  vectorBackend: 'pinecone' | 'local_memory';
}

const LOCAL_VECTOR_DIM = 128;
const OPENAI_EMBEDDINGS_URL = 'https://api.openai.com/v1/embeddings';
const DEFAULT_EMBEDDING_MODEL = 'text-embedding-3-small';

const STOP_WORDS = new Set([
  'the', 'is', 'a', 'an', 'and', 'or', 'of', 'to', 'in', 'for', 'on', 'with',
  'by', 'at', 'as', 'be', 'are', 'it', 'this', 'that', 'from', 'how', 'what',
  'where', 'when', 'why', 'who', 'can', 'do', 'does', 'i', 'my', 'me', 'you',
  'your', 'we', 'our', 'about', 'inside', 'into', 'will', 'would', 'should',
]);

/**
 * Validates that a configured Pinecone index host is a safe HTTPS *.pinecone.io endpoint
 * (prevents SSRF to loopback, metadata IPs, or arbitrary hosts).
 */
export function isValidPineconeHost(rawHost: string | undefined): string | null {
  if (!rawHost) return null;
  const normalized = rawHost.trim().replace(/\/+$/, '');
  const withScheme = normalized.startsWith('http://') || normalized.startsWith('https://')
    ? normalized
    : `https://${normalized}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (!host.endsWith('.pinecone.io')) return null;
    return `https://${host}`;
  } catch {
    return null;
  }
}

export function containsSecretLikeMaterial(text: string): boolean {
  return /\b(sk-[a-zA-Z0-9_-]{12,}|AIza[0-9A-Za-z_-]{20,}|pcsk_[a-zA-Z0-9_-]{12,}|ghp_[a-zA-Z0-9]{20,})\b|-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(
    text
  );
}

/** Splits markdown/text documents into readable overlapping chunks. */
export function chunkText(text: string, maxChars = 480, overlapChars = 60): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buffer = '';

  for (const para of paragraphs) {
    if (!buffer) {
      buffer = para;
    } else if (buffer.length + 2 + para.length <= maxChars) {
      buffer = `${buffer}\n\n${para}`;
    } else {
      chunks.push(buffer);
      const tail = overlapChars > 0 ? buffer.slice(-overlapChars) : '';
      buffer = tail ? `${tail.trim()}\n\n${para}` : para;
    }

    while (buffer.length > maxChars) {
      chunks.push(buffer.slice(0, maxChars).trim());
      const start = Math.max(0, maxChars - overlapChars);
      buffer = buffer.slice(start).trim();
    }
  }

  if (buffer.trim()) {
    chunks.push(buffer.trim());
  }
  return chunks;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
}

function hashToIndex(token: string, dim: number): { idx: number; sign: number } {
  const digest = crypto.createHash('sha256').update(token).digest();
  const idx = digest.readUInt16BE(0) % dim;
  const sign = digest[2] % 2 === 0 ? 1 : -1;
  return { idx, sign };
}

/**
 * Deterministic L2-normalized local embedding fallback used only when OPENAI_API_KEY is unset.
 * Enables real cosine similarity checks and Stage 12 in-scope / out-of-scope verification offline.
 */
export function computeLocalEmbedding(text: string): number[] {
  const vec = new Array<number>(LOCAL_VECTOR_DIM).fill(0);
  const tokens = tokenize(text);
  for (let i = 0; i < tokens.length; i += 1) {
    const t = tokens[i];
    const { idx, sign } = hashToIndex(t, LOCAL_VECTOR_DIM);
    vec[idx] += sign;
    // Light stem prefix helps singular/plural and tense matching.
    if (t.length >= 5) {
      const stem = hashToIndex(`stem:${t.slice(0, 5)}`, LOCAL_VECTOR_DIM);
      vec[stem.idx] += stem.sign * 0.6;
    }
    if (i + 1 < tokens.length) {
      const bi = hashToIndex(`${t}_${tokens[i + 1]}`, LOCAL_VECTOR_DIM);
      vec[bi.idx] += bi.sign * 0.7;
    }
  }
  const norm = Math.sqrt(vec.reduce((sum, v) => sum + v * v, 0));
  if (norm === 0) return vec;
  return vec.map((v) => v / norm);
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

async function embedTexts(
  texts: string[],
  fetchImpl: typeof fetch = fetch
): Promise<{ vectors: number[][]; provider: 'openai' | 'local_fallback' }> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) {
    return {
      vectors: texts.map((t) => computeLocalEmbedding(t)),
      provider: 'local_fallback',
    };
  }

  const model = process.env.OPENAI_EMBEDDING_MODEL?.trim() || DEFAULT_EMBEDDING_MODEL;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetchImpl(OPENAI_EMBEDDINGS_URL, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model, input: texts }),
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`OpenAI Embeddings API returned status ${res.status}`);
    }
    const data = (await res.json()) as {
      data?: Array<{ embedding: number[]; index: number }>;
    };
    const sorted = (data.data ?? []).sort((a, b) => a.index - b.index);
    return {
      vectors: sorted.map((d) => d.embedding),
      provider: 'openai',
    };
  } finally {
    clearTimeout(timeout);
  }
}

export class KnowledgeStore {
  private readonly docs = new Map<string, KnowledgeDocument>();
  private readonly chunks = new Map<string, KnowledgeChunkRecord>();

  clear(): void {
    this.docs.clear();
    this.chunks.clear();
  }

  getActiveBackend(): {
    vectorBackend: 'pinecone' | 'local_memory';
    embeddingProvider: 'openai' | 'local_fallback';
    pineconeHost: string | null;
  } {
    const pineconeKey = process.env.PINECONE_API_KEY?.trim();
    const pineconeHost = isValidPineconeHost(process.env.PINECONE_INDEX_HOST);
    const hasOpenAi = Boolean(process.env.OPENAI_API_KEY?.trim());
    return {
      vectorBackend: pineconeKey && pineconeHost ? 'pinecone' : 'local_memory',
      embeddingProvider: hasOpenAi ? 'openai' : 'local_fallback',
      pineconeHost,
    };
  }

  listDocuments(): KnowledgeDocument[] {
    return Array.from(this.docs.values())
      .filter((d) => d.status !== 'deleted')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  getDocument(id: string): KnowledgeDocument | null {
    return this.docs.get(id) ?? null;
  }

  getChunksForDocument(docId: string): KnowledgeChunkRecord[] {
    return Array.from(this.chunks.values())
      .filter((c) => c.docId === docId)
      .sort((a, b) => a.chunkIndex - b.chunkIndex);
  }

  async indexDocument(params: {
    title: string;
    sourcePath: string;
    content: string;
    uploadedBy: string;
    fetchImpl?: typeof fetch;
  }): Promise<{
    document: KnowledgeDocument;
    embedding: {
      chunkCount: number;
      dimensions: number;
      provider: 'openai' | 'local_fallback';
      vectorBackend: 'pinecone' | 'local_memory';
    };
  }> {
    const textChunks = chunkText(params.content);
    if (textChunks.length === 0) {
      throw new Error('Document content produced no indexable chunks.');
    }

    const fetchFn = params.fetchImpl ?? fetch;
    const { vectors, provider } = await embedTexts(textChunks, fetchFn);
    const { vectorBackend, pineconeHost } = this.getActiveBackend();
    const docId = `kdoc_${crypto.randomUUID()}`;

    const records: KnowledgeChunkRecord[] = textChunks.map((text, idx) => ({
      id: `${docId}#${idx}`,
      docId,
      title: params.title,
      sourcePath: params.sourcePath,
      chunkIndex: idx,
      text,
      vector: vectors[idx] ?? [],
    }));

    if (vectorBackend === 'pinecone' && pineconeHost && process.env.PINECONE_API_KEY) {
      const upsertRes = await fetchFn(`${pineconeHost}/vectors/upsert`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Api-Key': process.env.PINECONE_API_KEY.trim(),
        },
        body: JSON.stringify({
          namespace: 'mobix-approved-help',
          vectors: records.map((r) => ({
            id: r.id,
            values: r.vector,
            metadata: {
              docId: r.docId,
              title: r.title,
              sourcePath: r.sourcePath,
              chunkIndex: r.chunkIndex,
              text: r.text,
            },
          })),
        }),
      });
      if (!upsertRes.ok) {
        throw new Error(`Pinecone upsert failed with status ${upsertRes.status}`);
      }
    }

    // Store local metadata/vector copy when using local_memory (never store internal docs).
    if (vectorBackend === 'local_memory') {
      for (const rec of records) {
        this.chunks.set(rec.id, rec);
      }
    }

    const document: KnowledgeDocument = {
      id: docId,
      title: params.title,
      sourcePath: params.sourcePath,
      status: 'indexed',
      chunkCount: records.length,
      uploadedBy: params.uploadedBy,
      createdAt: new Date().toISOString(),
    };
    this.docs.set(docId, document);

    return {
      document,
      embedding: {
        chunkCount: records.length,
        dimensions: vectors[0]?.length ?? 0,
        provider,
        vectorBackend,
      },
    };
  }

  async deleteDocument(id: string, fetchImpl: typeof fetch = fetch): Promise<boolean> {
    const doc = this.docs.get(id);
    if (!doc || doc.status === 'deleted') return false;

    const { vectorBackend, pineconeHost } = this.getActiveBackend();
    if (vectorBackend === 'pinecone' && pineconeHost && process.env.PINECONE_API_KEY) {
      const ids = Array.from({ length: doc.chunkCount }, (_, idx) => `${doc.id}#${idx}`);
      await fetchImpl(`${pineconeHost}/vectors/delete`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Api-Key': process.env.PINECONE_API_KEY.trim(),
        },
        body: JSON.stringify({ namespace: 'mobix-approved-help', ids }),
      });
    }

    for (const [key, rec] of this.chunks.entries()) {
      if (rec.docId === id) {
        this.chunks.delete(key);
      }
    }
    this.docs.set(id, { ...doc, status: 'deleted' });
    return true;
  }

  async search(
    query: string,
    topK = 3,
    fetchImpl: typeof fetch = fetch
  ): Promise<KnowledgeSearchResult> {
    const trimmed = query.trim();
    const { vectorBackend, embeddingProvider, pineconeHost } = this.getActiveBackend();
    const threshold = embeddingProvider === 'openai' ? 0.35 : 0.22;

    if (!trimmed) {
      return { hits: [], abstained: true, threshold, embeddingProvider, vectorBackend };
    }

    const { vectors } = await embedTexts([trimmed], fetchImpl);
    const queryVector = vectors[0] ?? [];

    let candidates: KnowledgeSearchHit[] = [];
    if (vectorBackend === 'pinecone' && pineconeHost && process.env.PINECONE_API_KEY) {
      const res = await fetchImpl(`${pineconeHost}/query`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'Api-Key': process.env.PINECONE_API_KEY.trim(),
        },
        body: JSON.stringify({
          namespace: 'mobix-approved-help',
          vector: queryVector,
          topK: Math.max(1, Math.min(6, topK)),
          includeMetadata: true,
        }),
      });
      if (!res.ok) {
        throw new Error(`Pinecone query failed with status ${res.status}`);
      }
      const data = (await res.json()) as {
        matches?: Array<{
          score?: number;
          metadata?: {
            docId?: string;
            title?: string;
            sourcePath?: string;
            chunkIndex?: number;
            text?: string;
          };
        }>;
      };
      candidates = (data.matches ?? []).map((m) => ({
        docId: String(m.metadata?.docId ?? ''),
        title: String(m.metadata?.title ?? ''),
        sourcePath: String(m.metadata?.sourcePath ?? ''),
        chunkIndex: Number(m.metadata?.chunkIndex ?? 0),
        text: String(m.metadata?.text ?? ''),
        score: Number(m.score ?? 0),
      }));
    } else {
      const all = Array.from(this.chunks.values()).map((rec) => ({
        docId: rec.docId,
        title: rec.title,
        sourcePath: rec.sourcePath,
        chunkIndex: rec.chunkIndex,
        text: rec.text,
        score: cosineSimilarity(queryVector, rec.vector),
      }));
      candidates = all
        .sort((a, b) => b.score - a.score)
        .slice(0, Math.max(1, Math.min(6, topK)));
    }

    const hits = candidates.filter((c) => c.score >= threshold);
    return {
      hits,
      abstained: hits.length === 0,
      threshold,
      embeddingProvider,
      vectorBackend,
    };
  }
}

export const knowledgeStore = new KnowledgeStore();
