import crypto from 'node:crypto';
import type { CountryCode, SellerVerification, UserProfile } from '../../../src/types/domain.ts';
import { UserRole } from '../../../src/types/roles.ts';

export interface StoredUser extends UserProfile {
  passwordHash: string;
  passwordSalt: string;
}

export interface MaintenanceState {
  isActive: boolean;
  updatedBy: string | null;
  developerId: string | null;
  updatedAt: string | null;
}

/**
 * Password hashing using Node built-in scrypt + per-user random salt.
 */
export function hashPassword(password: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

export function verifyPassword(password: string, storedHash: string, salt: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/**
 * In-memory user, verification, revocation, and maintenance store for Stages 6-12.
 * Stage 13 swaps this cleanly to PostgreSQL tables.
 */
export class AuthStore {
  private readonly users = new Map<string, StoredUser>();
  private readonly emailIndex = new Map<string, string>();
  private readonly verifications = new Map<string, SellerVerification>();
  private readonly revokedSessionIds = new Set<string>();
  private maintenance: MaintenanceState = {
    isActive: false,
    updatedBy: null,
    developerId: null,
    updatedAt: null,
  };

  createUser(params: {
    fullName: string;
    email: string;
    password: string;
    role: UserRole;
    countryCode?: CountryCode;
    locale?: string;
    consentAt: string;
  }): StoredUser {
    const normalizedEmail = params.email.trim().toLowerCase();
    const { hash, salt } = hashPassword(params.password);
    const id = `usr_${crypto.randomUUID()}`;
    const user: StoredUser = {
      id,
      fullName: params.fullName.trim(),
      email: normalizedEmail,
      phoneNumber: null,
      role: params.role,
      countryCode: params.countryCode ?? 'IN',
      locale: params.locale ?? 'en-IN',
      consentAt: params.consentAt,
      isActive: true,
      createdAt: new Date().toISOString(),
      passwordHash: hash,
      passwordSalt: salt,
    };
    this.users.set(id, user);
    this.emailIndex.set(normalizedEmail, id);
    return user;
  }

  findByEmail(email: string): StoredUser | null {
    const id = this.emailIndex.get(email.trim().toLowerCase());
    return id ? (this.users.get(id) ?? null) : null;
  }

  findById(id: string): StoredUser | null {
    return this.users.get(id) ?? null;
  }

  hasAdminUser(): boolean {
    for (const user of this.users.values()) {
      if (user.role === UserRole.ADMIN || user.role === UserRole.SUPER_ADMIN) {
        return true;
      }
    }
    return false;
  }

  updateRole(userId: string, role: UserRole): StoredUser | null {
    const user = this.users.get(userId);
    if (!user) return null;
    const updated: StoredUser = { ...user, role };
    this.users.set(userId, updated);
    return updated;
  }

  revokeSession(sid: string): void {
    this.revokedSessionIds.add(sid);
  }

  isSessionRevoked(sid: string): boolean {
    return this.revokedSessionIds.has(sid);
  }

  createVerification(params: {
    userId: string;
    sellerType: 'individual' | 'business';
    businessName?: string | null;
  }): SellerVerification {
    const record: SellerVerification = {
      id: `kyc_${crypto.randomUUID()}`,
      userId: params.userId,
      sellerType: params.sellerType,
      businessName: params.businessName?.trim() || null,
      kycStatus: 'pending',
      rejectionReason: null,
      verifiedAt: null,
    };
    this.verifications.set(record.id, record);
    return record;
  }

  getLatestVerificationByUser(userId: string): SellerVerification | null {
    const list = Array.from(this.verifications.values()).filter((v) => v.userId === userId);
    return list.length > 0 ? list[list.length - 1] : null;
  }

  listVerifications(): SellerVerification[] {
    return Array.from(this.verifications.values());
  }

  listUsers(): UserProfile[] {
    return Array.from(this.users.values()).map(toPublicProfile);
  }

  decideVerification(
    id: string,
    decision: 'verified' | 'rejected' | 'needs_info',
    rejectionReason?: string | null
  ): SellerVerification | null {
    const existing = this.verifications.get(id);
    if (!existing) return null;
    const updated: SellerVerification = {
      ...existing,
      kycStatus: decision,
      rejectionReason: decision === 'verified' ? null : (rejectionReason?.trim() || null),
      verifiedAt: decision === 'verified' ? new Date().toISOString() : null,
    };
    this.verifications.set(id, updated);
    if (decision === 'verified') {
      const targetRole =
        existing.sellerType === 'business'
          ? UserRole.BUSINESS_SELLER
          : UserRole.INDIVIDUAL_SELLER;
      const user = this.users.get(existing.userId);
      if (user && user.role === UserRole.BUYER) {
        this.updateRole(user.id, targetRole);
      }
    }
    return updated;
  }

  getMaintenance(): MaintenanceState {
    return { ...this.maintenance };
  }

  setMaintenance(params: {
    isActive: boolean;
    updatedBy: string;
    developerId?: string | null;
  }): MaintenanceState {
    this.maintenance = {
      isActive: params.isActive,
      updatedBy: params.updatedBy,
      developerId: params.developerId ?? null,
      updatedAt: new Date().toISOString(),
    };
    return this.getMaintenance();
  }

  clear(): void {
    this.users.clear();
    this.emailIndex.clear();
    this.verifications.clear();
    this.revokedSessionIds.clear();
    this.maintenance = {
      isActive: false,
      updatedBy: null,
      developerId: null,
      updatedAt: null,
    };
  }
}

export function toPublicProfile(user: StoredUser): UserProfile {
  const { passwordHash: _hash, passwordSalt: _salt, ...profile } = user;
  return profile;
}

export const authStore = new AuthStore();
