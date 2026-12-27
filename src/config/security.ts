/**
 * Security boundary guards shared between config, tests, and Stage 8/12 server modules.
 * Pure functions only — safe to import in tests and server code.
 */

export const ALLOWED_KNOWLEDGE_PREFIX = 'knowledge/approved/';

export const BLOCKED_KNOWLEDGE_PREFIXES = [
  'docs/',
  'server/',
  'src/',
  'tests/',
  'node_modules/',
  '.env',
  '.git/',
] as const;

export const SERVER_ONLY_SECRET_NAMES = [
  'GEMINI_API_KEY',
  'OPENAI_API_KEY',
  'PINECONE_API_KEY',
  'PINECONE_INDEX_HOST',
  'RAZORPAY_KEY_SECRET',
  'DATABASE_URL',
  'SESSION_SECRET',
] as const;

/**
 * Prevents internal specs (/docs/), source files, secrets, or path traversal
 * from ever being embedded into Pinecone / vector search (Stage 12).
 */
export function isPathAllowedForKnowledgeIndex(rawPath: string): boolean {
  if (!rawPath || typeof rawPath !== 'string') return false;
  const normalized = rawPath.replace(/\\/g, '/').trim().replace(/^\/+/, '');
  if (normalized.includes('..') || normalized.includes('\0')) return false;
  if (!normalized.startsWith(ALLOWED_KNOWLEDGE_PREFIX)) return false;
  if (!/\.(md|txt)$/i.test(normalized)) return false;
  for (const blocked of BLOCKED_KNOWLEDGE_PREFIXES) {
    if (normalized.startsWith(blocked) || normalized.includes(`/${blocked}`)) {
      return false;
    }
  }
  return true;
}

const FORBIDDEN_PAYMENT_FIELD_PATTERN =
  /^(card_?number|pan|cvv|cvc|card_?pin|upi_?pin|pin|expiry|exp_?month|exp_?year|password|otp)$/i;

/**
 * Checks a payment payload object recursively for forbidden sensitive card/auth fields (PCI DSS).
 */
export function findForbiddenPaymentFields(payload: unknown): string[] {
  const hits: string[] = [];
  const visit = (node: unknown, path: string): void => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach((item, idx) => visit(item, `${path}[${idx}]`));
      return;
    }
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      const nextPath = path ? `${path}.${key}` : key;
      if (FORBIDDEN_PAYMENT_FIELD_PATTERN.test(key)) {
        hits.push(nextPath);
      }
      visit(value, nextPath);
    }
  };
  visit(payload, '');
  return hits;
}
