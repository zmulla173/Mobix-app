import crypto from 'node:crypto';
import type { UserRole } from '../../../src/types/roles.ts';

export interface AuditLogEntry {
  id: string;
  actorId: string | null;
  actorRole: UserRole | null;
  action: string;
  resourceType: string;
  resourceId: string | null;
  outcome: 'success' | 'failure' | 'denied';
  requestId: string | null;
  createdAt: string;
}

/**
 * Append-only security audit log store (in-memory until Stage 13 PostgreSQL).
 * Strictly excludes passwords, tokens, secrets, and raw card/PII payloads.
 */
export class AuditStore {
  private readonly entries: AuditLogEntry[] = [];

  record(entry: Omit<AuditLogEntry, 'id' | 'createdAt'>): AuditLogEntry {
    const saved: AuditLogEntry = {
      id: `aud_${crypto.randomUUID()}`,
      ...entry,
      createdAt: new Date().toISOString(),
    };
    this.entries.unshift(saved);
    if (this.entries.length > 500) {
      this.entries.pop();
    }
    return saved;
  }

  list(limit = 100): AuditLogEntry[] {
    return this.entries.slice(0, Math.max(1, Math.min(200, limit)));
  }

  clear(): void {
    this.entries.length = 0;
  }
}

export const auditStore = new AuditStore();
