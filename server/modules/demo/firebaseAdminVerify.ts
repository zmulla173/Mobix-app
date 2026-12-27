import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../middleware/errors.ts';
import { verifySessionToken } from '../auth/token.ts';
import { authStore } from '../auth/auth.store.ts';
import { hasPermission } from '../../../src/types/roles.ts';

const FIREBASE_CERT_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
const BOOTSTRAPPED_ADMIN_EMAIL = 'zmulla173@gmail.com';

let certCache: { certs: Record<string, string>; expiresAt: number } | null = null;

function readFirebaseProjectId(): string | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: unknown };
    return typeof parsed.projectId === 'string' && parsed.projectId ? parsed.projectId : null;
  } catch {
    return null;
  }
}

async function fetchGooglePublicCerts(): Promise<Record<string, string>> {
  if (certCache && Date.now() < certCache.expiresAt) {
    return certCache.certs;
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const resp = await fetch(FIREBASE_CERT_URL, { signal: controller.signal });
    if (!resp.ok) {
      throw new Error('Unable to fetch Firebase public verification certificates.');
    }
    const certs = (await resp.json()) as Record<string, string>;
    const cacheControl = resp.headers.get('cache-control') ?? '';
    const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
    const ttlMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 3600 * 1000;
    certCache = { certs, expiresAt: Date.now() + Math.min(ttlMs, 6 * 3600 * 1000) };
    return certs;
  } finally {
    clearTimeout(timeout);
  }
}

function decodeBase64UrlJson<T>(segment: string): T | null {
  try {
    const decoded = Buffer.from(segment, 'base64url').toString('utf8');
    return JSON.parse(decoded) as T;
  } catch {
    return null;
  }
}

function getAllowedAdminEmails(): Set<string> {
  const emails = new Set<string>([BOOTSTRAPPED_ADMIN_EMAIL]);
  const extra = process.env.MOBIX_ADMIN_EMAILS;
  if (extra) {
    for (const part of extra.split(',')) {
      const normalized = part.trim().toLowerCase();
      if (normalized) emails.add(normalized);
    }
  }
  return emails;
}

/**
 * Verifies a Firebase ID token cryptographically (RS256) using Google's public x509 certs.
 * Needs zero IAM permissions, so it works reliably on Firebase Starter Tier projects.
 */
async function verifyFirebaseAdminIdToken(idToken: string): Promise<{ uid: string; email: string } | null> {
  const projectId = readFirebaseProjectId();
  if (!projectId) return null;

  const parts = idToken.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;

  const header = decodeBase64UrlJson<{ alg?: string; kid?: string }>(headerB64);
  const payload = decodeBase64UrlJson<{
    aud?: string;
    iss?: string;
    sub?: string;
    exp?: number;
    iat?: number;
    email?: string;
    email_verified?: boolean;
  }>(payloadB64);

  if (!header || header.alg !== 'RS256' || !header.kid || !payload) return null;
  const nowSec = Math.floor(Date.now() / 1000);
  const allowedEmails = getAllowedAdminEmails();
  const normalizedEmail = typeof payload.email === 'string' ? payload.email.toLowerCase() : '';
  if (
    payload.aud !== projectId ||
    payload.iss !== `https://securetoken.google.com/${projectId}` ||
    !payload.sub ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    typeof payload.iat !== 'number' ||
    payload.iat > nowSec + 60 ||
    payload.email_verified !== true ||
    !allowedEmails.has(normalizedEmail)
  ) {
    return null;
  }

  const certs = await fetchGooglePublicCerts();
  const pem = certs[header.kid];
  if (!pem) return null;

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = Buffer.from(sigB64, 'base64url');
  const valid = verifier.verify(pem, signature);
  if (!valid) return null;

  return { uid: payload.sub, email: normalizedEmail };
}

/**
 * Reusable middleware protecting admin API routes.
 * Accepts either:
 *  - A cryptographically verified Firebase Admin ID token (`email_verified` + allowlisted admin email)
 *  - A Mobix server session token whose live role has the required RBAC permission
 */
export function requireAdminPermission(permission: Parameters<typeof hasPermission>[1]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Admin authentication is required for this action.'));
      return;
    }
    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Admin authentication token is empty.'));
      return;
    }

    // First try existing Mobix HMAC session token (used by unit/integration tests).
    const session = verifySessionToken(token);
    if (session && !authStore.isSessionRevoked(session.sid)) {
      const user = authStore.findById(session.sub);
      if (user && user.isActive && hasPermission(user.role, permission)) {
        req.auth = {
          userId: user.id,
          sessionId: session.sid,
          role: user.role,
          email: user.email,
        };
        next();
        return;
      }
      next(new AppError(403, 'FORBIDDEN', 'Admin permissions are required.'));
      return;
    }

    // Otherwise verify Firebase ID token via Google's public RS256 certificates.
    void verifyFirebaseAdminIdToken(token)
      .then((verified) => {
        if (!verified) {
          next(new AppError(403, 'FORBIDDEN', 'Verified admin credentials are required.'));
          return;
        }
        req.auth = {
          userId: verified.uid,
          sessionId: `fb_${verified.uid.slice(0, 12)}`,
          role: 'admin' as never,
          email: verified.email,
        };
        next();
      })
      .catch(() => {
        next(new AppError(503, 'AUTH_VERIFY_UNAVAILABLE', 'Unable to verify admin token right now.'));
      });
  };
}

/**
 * Middleware protecting `/api/v1/demo/admin/*` routes.
 */
export const requireDemoAdmin = requireAdminPermission('catalog:moderate');
