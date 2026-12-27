import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  clampString,
  FIRESTORE_MAX_LENGTHS,
  isValidFirestoreId,
} from '../config/firebaseSchema.ts';
import { DEMO_CATALOG_SEED, type DemoListingSeedItem } from '../data/demoCatalogSeed.ts';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type {
  AuditLogEntry,
  EnquiryMessage,
  EnquiryThread,
  ListingReport,
  PhoneListing,
  PlatformSettings,
  SellerAccountKind,
  SellerApprovalStatus,
  SellerProfileRecord,
} from '../types/domain.ts';
import { UserRole } from '../types/roles.ts';
import { mapDocToPhoneListing, sanitizePhonePayload, timestampToIso } from './firestorePayload.ts';

const DEMO_COLLECTION = 'demoListings';
const SELLER_PROFILES_COLLECTION = 'sellerProfiles';
const ENQUIRIES_COLLECTION = 'enquiries';
const REPORTS_COLLECTION = 'reports';
const AUDIT_COLLECTION = 'auditLogs';
const SETTINGS_COLLECTION = 'settings';
const USERS_COLLECTION = 'users';
const PHONES_COLLECTION = 'phones';

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeSlug(brand: string, model: string, suffix?: string): string {
  const base = `${brand}-${model}${suffix ? `-${suffix}` : ''}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, FIRESTORE_MAX_LENGTHS.slug);
  return base || 'mobix-phone';
}

export async function writeAuditLog(action: string, targetPath: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const id = makeId('audit');
  try {
    await setDoc(doc(db, AUDIT_COLLECTION, id), {
      id,
      actorId: uid,
      action: clampString(action, FIRESTORE_MAX_LENGTHS.auditAction),
      targetPath: clampString(targetPath, FIRESTORE_MAX_LENGTHS.auditTargetPath),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking for caller UX if caller lacks admin audit permissions.
  }
}

/* ---------------- Platform Settings (DEMO_MODE + Maintenance) ---------------- */

export async function loadPlatformSettings(): Promise<PlatformSettings> {
  try {
    const snap = await getDoc(doc(db, SETTINGS_COLLECTION, 'platform'));
    if (!snap.exists()) {
      return {
        demoModeEnabled: true,
        maintenanceEnabled: false,
        updatedBy: null,
        updatedAt: new Date(0).toISOString(),
      };
    }
    const data = snap.data() as Record<string, unknown>;
    return {
      demoModeEnabled: data.demoModeEnabled !== false,
      maintenanceEnabled: Boolean(data.maintenanceEnabled),
      updatedBy: typeof data.updatedBy === 'string' ? data.updatedBy : null,
      updatedAt: timestampToIso(data.updatedAt),
    };
  } catch {
    return {
      demoModeEnabled: true,
      maintenanceEnabled: false,
      updatedBy: null,
      updatedAt: new Date(0).toISOString(),
    };
  }
}

export async function savePlatformSettings(
  next: { demoModeEnabled: boolean; maintenanceEnabled: boolean }
): Promise<PlatformSettings> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin sign-in is required to update platform settings.');
  const path = `${SETTINGS_COLLECTION}/platform`;
  try {
    await setDoc(doc(db, SETTINGS_COLLECTION, 'platform'), {
      demoModeEnabled: Boolean(next.demoModeEnabled),
      maintenanceEnabled: Boolean(next.maintenanceEnabled),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(
      `settings.update demoMode=${next.demoModeEnabled} maintenance=${next.maintenanceEnabled}`,
      path
    );
    return {
      demoModeEnabled: Boolean(next.demoModeEnabled),
      maintenanceEnabled: Boolean(next.maintenanceEnabled),
      updatedBy: uid,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/* ---------------- Separated Demo Listings CRUD (Admin only writes) ---------------- */

function mapDocToDemoItem(data: Record<string, unknown>): DemoListingSeedItem {
  return {
    id: String(data.id),
    slug: String(data.slug),
    brand: String(data.brand),
    model: String(data.model),
    variant: String(data.variant ?? `${data.ramGb}GB / ${data.storageGb}GB`),
    title: String(data.title),
    listingType: data.listingType as DemoListingSeedItem['listingType'],
    conditionGrade: data.conditionGrade as DemoListingSeedItem['conditionGrade'],
    ramGb: Number(data.ramGb),
    storageGb: Number(data.storageGb),
    color: String(data.color),
    displaySpec: String(data.displaySpec ?? ''),
    processor: String(data.processor ?? ''),
    cameraSpec: String(data.cameraSpec ?? ''),
    batteryCapacityMah: Number(data.batteryCapacityMah ?? 4500),
    batteryHealthPct:
      data.batteryHealthPct === null || data.batteryHealthPct === undefined
        ? null
        : Number(data.batteryHealthPct),
    batterySource: (data.batterySource ?? 'unverified') as DemoListingSeedItem['batterySource'],
    os: String(data.os ?? 'Android'),
    network: String(data.network ?? '5G Dual SIM'),
    priceInr: Number(data.priceInr),
    originalPriceInr:
      data.originalPriceInr === null || data.originalPriceInr === undefined
        ? null
        : Number(data.originalPriceInr),
    isNegotiable: Boolean(data.isNegotiable),
    sellerType: (data.sellerType ?? 'business') as 'business' | 'individual',
    sellerName: String(data.sellerName ?? 'Demo Seller'),
    sellerLocation: String(data.sellerLocation ?? 'India'),
    deliveryMode: (data.deliveryMode ?? 'both') as 'pickup' | 'delivery' | 'both',
    stockQty: Number(data.stockQty ?? 1),
    description: String(data.description ?? ''),
    imageUrl: String(data.imageUrl ?? ''),
    imageAlt: String(data.imageAlt ?? data.title ?? 'Smartphone'),
    countryCode: (data.countryCode ?? 'IN') as DemoListingSeedItem['countryCode'],
    isActive: Boolean(data.isActive),
    createdAt: timestampToIso(data.createdAt),
  };
}

function sanitizeDemoPayload(item: DemoListingSeedItem): Record<string, unknown> {
  const safeId = isValidFirestoreId(item.id) ? item.id : makeId('demo');
  const safeImage = item.imageUrl && !item.imageUrl.startsWith('data:') ? item.imageUrl : '';
  return {
    id: safeId,
    slug: makeSlug(item.brand, item.model, safeId.slice(-6)),
    brand: clampString(item.brand, FIRESTORE_MAX_LENGTHS.brand),
    model: clampString(item.model, FIRESTORE_MAX_LENGTHS.model),
    variant: clampString(item.variant, FIRESTORE_MAX_LENGTHS.variant),
    title: clampString(item.title, FIRESTORE_MAX_LENGTHS.title),
    description: clampString(item.description, FIRESTORE_MAX_LENGTHS.description),
    listingType: item.listingType,
    conditionGrade: item.conditionGrade,
    ramGb: Math.max(1, Math.min(64, Math.round(item.ramGb))),
    storageGb: Math.max(8, Math.min(4096, Math.round(item.storageGb))),
    color: clampString(item.color, FIRESTORE_MAX_LENGTHS.color),
    displaySpec: clampString(item.displaySpec, 120),
    processor: clampString(item.processor, 120),
    cameraSpec: clampString(item.cameraSpec, 160),
    batteryCapacityMah: Math.max(500, Math.min(20000, Math.round(item.batteryCapacityMah || 4500))),
    batteryHealthPct:
      item.batteryHealthPct === null
        ? null
        : Math.max(0, Math.min(100, Math.round(item.batteryHealthPct))),
    batterySource: item.batterySource,
    os: clampString(item.os, 64),
    network: clampString(item.network, 80),
    priceInr: Math.max(100, Math.min(10000000, Math.round(item.priceInr))),
    originalPriceInr:
      item.originalPriceInr && item.originalPriceInr > 0
        ? Math.max(0, Math.min(10000000, Math.round(item.originalPriceInr)))
        : null,
    isNegotiable: Boolean(item.isNegotiable),
    sellerType: item.sellerType,
    sellerName: clampString(item.sellerName, 120),
    sellerLocation: clampString(item.sellerLocation, FIRESTORE_MAX_LENGTHS.location),
    deliveryMode: item.deliveryMode,
    stockQty: Math.max(0, Math.min(10000, Math.round(item.stockQty))),
    imageUrl: clampString(safeImage, 512),
    imageAlt: clampString(item.imageAlt || item.title, 240),
    countryCode: item.countryCode || 'IN',
    isActive: Boolean(item.isActive),
    isDemo: true,
  };
}

export async function listDemoListings(includeInactive = false): Promise<DemoListingSeedItem[]> {
  try {
    const q = includeInactive
      ? query(collection(db, DEMO_COLLECTION), limit(50))
      : query(collection(db, DEMO_COLLECTION), where('isActive', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapDocToDemoItem(d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, DEMO_COLLECTION);
  }
}

export async function upsertDemoListing(
  item: DemoListingSeedItem,
  isNew: boolean
): Promise<DemoListingSeedItem> {
  const payload = sanitizeDemoPayload(item);
  const id = String(payload.id);
  const path = `${DEMO_COLLECTION}/${id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, DEMO_COLLECTION, id), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, DEMO_COLLECTION, id), {
        ...payload,
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog(isNew ? 'demo_listing.create' : 'demo_listing.update', path);
    return {
      ...item,
      id,
      slug: String(payload.slug),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteDemoListing(id: string): Promise<void> {
  if (!isValidFirestoreId(id)) return;
  const path = `${DEMO_COLLECTION}/${id}`;
  try {
    await deleteDoc(doc(db, DEMO_COLLECTION, id));
    await writeAuditLog('demo_listing.delete', path);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importDemoListingsBatch(
  items: readonly DemoListingSeedItem[]
): Promise<number> {
  const slice = items.slice(0, 10);
  if (slice.length === 0) return 0;
  try {
    const batch = writeBatch(db);
    for (const item of slice) {
      const payload = sanitizeDemoPayload(item);
      const ref = doc(db, DEMO_COLLECTION, String(payload.id));
      batch.set(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await writeAuditLog(`demo_listing.batch_import (${slice.length})`, DEMO_COLLECTION);
    return slice.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, DEMO_COLLECTION);
  }
}

export async function resetDemoListingsToSeed(): Promise<number> {
  try {
    const existing = await getDocs(query(collection(db, DEMO_COLLECTION), limit(50)));
    const batch = writeBatch(db);
    for (const snap of existing.docs) {
      batch.delete(snap.ref);
    }
    for (const seed of DEMO_CATALOG_SEED) {
      const payload = sanitizeDemoPayload(seed);
      batch.set(doc(db, DEMO_COLLECTION, String(payload.id)), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await writeAuditLog(`demo_listing.reset (${DEMO_CATALOG_SEED.length})`, DEMO_COLLECTION);
    return DEMO_CATALOG_SEED.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, DEMO_COLLECTION);
  }
}

/* ---------------- Real Listings Management (Sellers + Admin) ---------------- */

export async function listMyPhoneListings(sellerId: string): Promise<PhoneListing[]> {
  if (!isValidFirestoreId(sellerId)) return [];
  try {
    const q = query(
      collection(db, PHONES_COLLECTION),
      where('sellerId', '==', sellerId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapDocToPhoneListing(d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PHONES_COLLECTION);
  }
}

export async function listAllPhonesForAdmin(): Promise<PhoneListing[]> {
  try {
    const snap = await getDocs(query(collection(db, PHONES_COLLECTION), limit(50)));
    return snap.docs.map((d) => mapDocToPhoneListing(d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, PHONES_COLLECTION);
  }
}

export async function saveRealPhoneListing(
  listing: PhoneListing,
  sellerUid: string,
  isNew: boolean,
  isAdminUser: boolean
): Promise<PhoneListing> {
  const safeStatus: PhoneListing['status'] = isAdminUser
    ? listing.status
    : listing.status === 'available'
      ? 'pending_review'
      : listing.status;

  const basePayload = sanitizePhonePayload({ ...listing, status: safeStatus, isMockData: false }, sellerUid);
  const fullPayload: Record<string, unknown> = {
    ...basePayload,
    isMockData: false,
  };
  if (listing.variant) fullPayload.variant = clampString(listing.variant, FIRESTORE_MAX_LENGTHS.variant);
  if (listing.description) fullPayload.description = clampString(listing.description, FIRESTORE_MAX_LENGTHS.description);
  if (listing.originalPriceMinor !== undefined) {
    fullPayload.originalPriceMinor =
      listing.originalPriceMinor === null || !Number.isFinite(listing.originalPriceMinor)
        ? null
        : Math.max(0, Math.min(1_000_000_000, Math.round(listing.originalPriceMinor)));
  }
  if (listing.isNegotiable !== undefined) fullPayload.isNegotiable = Boolean(listing.isNegotiable);
  if (listing.batteryCapacityMah !== undefined) {
    fullPayload.batteryCapacityMah =
      listing.batteryCapacityMah === null || !Number.isFinite(listing.batteryCapacityMah)
        ? null
        : Math.max(500, Math.min(20000, Math.round(listing.batteryCapacityMah)));
  }
  if (listing.location) fullPayload.location = clampString(listing.location, FIRESTORE_MAX_LENGTHS.location);
  if (listing.purchaseDate) fullPayload.purchaseDate = clampString(listing.purchaseDate, 40);
  if (listing.accessories) fullPayload.accessories = clampString(listing.accessories, FIRESTORE_MAX_LENGTHS.accessories);
  if (listing.deliveryMode) fullPayload.deliveryMode = listing.deliveryMode;

  const path = `${PHONES_COLLECTION}/${basePayload.id}`;
  try {
    if (isNew) {
      await setDoc(doc(db, PHONES_COLLECTION, basePayload.id), {
        ...fullPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const updatePayload: Record<string, unknown> = {
        title: fullPayload.title,
        color: fullPayload.color,
        specs: fullPayload.specs,
        battery: fullPayload.battery,
        warranty: fullPayload.warranty,
        price: fullPayload.price,
        stockQty: fullPayload.stockQty,
        media: fullPayload.media,
        status: fullPayload.status,
        updatedAt: serverTimestamp(),
      };
      for (const optKey of [
        'variant',
        'description',
        'originalPriceMinor',
        'isNegotiable',
        'batteryCapacityMah',
        'location',
        'purchaseDate',
        'accessories',
        'deliveryMode',
      ] as const) {
        if (optKey in fullPayload) {
          updatePayload[optKey] = fullPayload[optKey];
        }
      }
      await updateDoc(doc(db, PHONES_COLLECTION, basePayload.id), updatePayload);
    }
    if (isAdminUser) {
      await writeAuditLog(isNew ? 'phone.create' : 'phone.moderate_update', path);
    }
    return {
      ...listing,
      id: basePayload.id,
      slug: basePayload.slug,
      status: safeStatus,
      isMockData: false,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updatePhoneListingStatus(
  phoneId: string,
  status: PhoneListing['status'],
  isAdminUser: boolean
): Promise<void> {
  if (!isValidFirestoreId(phoneId)) return;
  const path = `${PHONES_COLLECTION}/${phoneId}`;
  try {
    await updateDoc(doc(db, PHONES_COLLECTION, phoneId), {
      status,
      updatedAt: serverTimestamp(),
    });
    if (isAdminUser) {
      await writeAuditLog(`phone.status -> ${status}`, path);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRealPhoneListing(phoneId: string, isAdminUser: boolean): Promise<void> {
  if (!isValidFirestoreId(phoneId)) return;
  const path = `${PHONES_COLLECTION}/${phoneId}`;
  try {
    await deleteDoc(doc(db, PHONES_COLLECTION, phoneId));
    if (isAdminUser) {
      await writeAuditLog('phone.delete', path);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/* ---------------- Seller Profiles & Role Upgrade Applications ---------------- */

function mapDocToSellerProfile(data: Record<string, unknown>): SellerProfileRecord {
  return {
    id: String(data.id),
    userId: String(data.userId),
    sellerType: data.sellerType as SellerAccountKind,
    fullName: String(data.fullName),
    contactNumber: String(data.contactNumber),
    email: String(data.email),
    cityLocation: String(data.cityLocation),
    businessName: typeof data.businessName === 'string' ? data.businessName : null,
    businessAddress: typeof data.businessAddress === 'string' ? data.businessAddress : null,
    shopDetails: typeof data.shopDetails === 'string' ? data.shopDetails : null,
    verificationDocRef: typeof data.verificationDocRef === 'string' ? data.verificationDocRef : null,
    approvalStatus: data.approvalStatus as SellerApprovalStatus,
    adminNote: typeof data.adminNote === 'string' ? data.adminNote : null,
    subscriptionPlan: (data.subscriptionPlan ?? null) as SellerProfileRecord['subscriptionPlan'],
    publicDisplayName: typeof data.publicDisplayName === 'string' ? data.publicDisplayName : null,
    bio: typeof data.bio === 'string' ? data.bio : null,
    dispatchNote: typeof data.dispatchNote === 'string' ? data.dispatchNote : null,
    responseTime: typeof data.responseTime === 'string' ? data.responseTime : null,
    returnPolicyNote: typeof data.returnPolicyNote === 'string' ? data.returnPolicyNote : null,
    gstin: typeof data.gstin === 'string' ? data.gstin : null,
    storeHours: typeof data.storeHours === 'string' ? data.storeHours : null,
    pickupLocation: typeof data.pickupLocation === 'string' ? data.pickupLocation : null,
    supportEmail: typeof data.supportEmail === 'string' ? data.supportEmail : null,
    supportPhone: typeof data.supportPhone === 'string' ? data.supportPhone : null,
    payoutMethod:
      data.payoutMethod === 'upi' || data.payoutMethod === 'bank_transfer'
        ? data.payoutMethod
        : null,
    maskedPayoutRef: typeof data.maskedPayoutRef === 'string' ? data.maskedPayoutRef : null,
    payoutStatus:
      data.payoutStatus === 'unverified' || data.payoutStatus === 'verified'
        ? data.payoutStatus
        : null,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function getMySellerProfile(userId: string): Promise<SellerProfileRecord | null> {
  if (!isValidFirestoreId(userId)) return null;
  try {
    const snap = await getDoc(doc(db, SELLER_PROFILES_COLLECTION, userId));
    if (!snap.exists()) return null;
    return mapDocToSellerProfile(snap.data() as Record<string, unknown>);
  } catch {
    return null;
  }
}

export async function listAllSellerProfiles(): Promise<SellerProfileRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, SELLER_PROFILES_COLLECTION), limit(50)));
    return snap.docs.map((d) => mapDocToSellerProfile(d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, SELLER_PROFILES_COLLECTION);
  }
}

export async function submitSellerApplication(input: {
  userId: string;
  sellerType: SellerAccountKind;
  fullName: string;
  contactNumber: string;
  email: string;
  cityLocation: string;
  businessName?: string;
  businessAddress?: string;
  shopDetails?: string;
  verificationDocRef?: string;
}): Promise<SellerProfileRecord> {
  const path = `${SELLER_PROFILES_COLLECTION}/${input.userId}`;
  const docData: Record<string, unknown> = {
    id: input.userId,
    userId: input.userId,
    sellerType: input.sellerType,
    fullName: clampString(input.fullName, FIRESTORE_MAX_LENGTHS.fullName),
    contactNumber: clampString(input.contactNumber, FIRESTORE_MAX_LENGTHS.phoneNumber),
    email: clampString(input.email, FIRESTORE_MAX_LENGTHS.email),
    cityLocation: clampString(input.cityLocation, FIRESTORE_MAX_LENGTHS.location),
    businessName: input.businessName ? clampString(input.businessName, FIRESTORE_MAX_LENGTHS.businessName) : null,
    businessAddress: input.businessAddress ? clampString(input.businessAddress, FIRESTORE_MAX_LENGTHS.businessAddress) : null,
    shopDetails: input.shopDetails ? clampString(input.shopDetails, FIRESTORE_MAX_LENGTHS.shopDetails) : null,
    verificationDocRef: input.verificationDocRef ? clampString(input.verificationDocRef, FIRESTORE_MAX_LENGTHS.docRef) : null,
    approvalStatus: 'pending',
    adminNote: null,
    subscriptionPlan: input.sellerType === 'business_seller' ? 'free' : null,
  };
  const docRef = doc(db, SELLER_PROFILES_COLLECTION, input.userId);
  try {
    const existingSnap = await getDoc(docRef);
    const now = new Date().toISOString();
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        fullName: docData.fullName,
        contactNumber: docData.contactNumber,
        cityLocation: docData.cityLocation,
        businessName: docData.businessName,
        businessAddress: docData.businessAddress,
        shopDetails: docData.shopDetails,
        verificationDocRef: docData.verificationDocRef,
        updatedAt: serverTimestamp(),
      });
      const existingData = existingSnap.data() as Record<string, unknown>;
      return mapDocToSellerProfile({
        ...existingData,
        fullName: docData.fullName,
        contactNumber: docData.contactNumber,
        cityLocation: docData.cityLocation,
        businessName: docData.businessName,
        businessAddress: docData.businessAddress,
        shopDetails: docData.shopDetails,
        verificationDocRef: docData.verificationDocRef,
        updatedAt: now,
      });
    }
    await setDoc(docRef, {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return mapDocToSellerProfile({ ...docData, createdAt: now, updatedAt: now });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateSellerProfilePlan(
  userId: string,
  plan: 'free' | 'starter' | 'pro'
): Promise<void> {
  if (!isValidFirestoreId(userId)) return;
  const path = `${SELLER_PROFILES_COLLECTION}/${userId}`;
  try {
    await updateDoc(doc(db, SELLER_PROFILES_COLLECTION, userId), {
      subscriptionPlan: plan,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function moderateSellerApplication(
  userId: string,
  sellerType: SellerAccountKind,
  status: SellerApprovalStatus,
  adminNote: string
): Promise<void> {
  if (!isValidFirestoreId(userId)) return;
  const profilePath = `${SELLER_PROFILES_COLLECTION}/${userId}`;
  try {
    await updateDoc(doc(db, SELLER_PROFILES_COLLECTION, userId), {
      approvalStatus: status,
      adminNote: clampString(adminNote, FIRESTORE_MAX_LENGTHS.moderatorNote),
      updatedAt: serverTimestamp(),
    });
    if (status === 'approved') {
      await updateDoc(doc(db, USERS_COLLECTION, userId), {
        role: sellerType,
        updatedAt: serverTimestamp(),
      });
    }
    await writeAuditLog(`seller.${status} (${sellerType})`, profilePath);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, profilePath);
  }
}

/* ---------------- Admin Users, Reports, & Audit Logs ---------------- */

export interface AdminUserSummary {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  countryCode: string;
  createdAt: string;
}

export async function listAllUsersForAdmin(): Promise<AdminUserSummary[]> {
  try {
    const snap = await getDocs(query(collection(db, USERS_COLLECTION), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id),
        fullName: String(data.fullName ?? 'User'),
        email: String(data.email ?? ''),
        role: (data.role ?? UserRole.BUYER) as UserRole,
        isActive: data.isActive !== false,
        countryCode: String(data.countryCode ?? 'IN'),
        createdAt: timestampToIso(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, USERS_COLLECTION);
  }
}

export async function listAuditLogsForAdmin(): Promise<AuditLogEntry[]> {
  try {
    const snap = await getDocs(query(collection(db, AUDIT_COLLECTION), limit(50)));
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: String(data.id),
          actorId: String(data.actorId),
          action: String(data.action),
          targetPath: String(data.targetPath),
          createdAt: timestampToIso(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, AUDIT_COLLECTION);
  }
}

export async function submitReport(input: {
  targetType: ListingReport['targetType'];
  targetId: string;
  targetLabel: string;
  reason: string;
}): Promise<ListingReport> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to submit a report.');
  const id = makeId('rpt');
  const path = `${REPORTS_COLLECTION}/${id}`;
  const docData = {
    id,
    targetType: input.targetType,
    targetId: isValidFirestoreId(input.targetId) ? input.targetId : 'unknown',
    targetLabel: clampString(input.targetLabel, 160),
    reporterId: uid,
    reason: clampString(input.reason, FIRESTORE_MAX_LENGTHS.reportReason),
    status: 'open' as const,
    adminNote: null,
  };
  try {
    await setDoc(doc(db, REPORTS_COLLECTION, id), {
      ...docData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const now = new Date().toISOString();
    return { ...docData, createdAt: now, updatedAt: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listReportsForAdmin(): Promise<ListingReport[]> {
  try {
    const snap = await getDocs(query(collection(db, REPORTS_COLLECTION), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id),
        targetType: data.targetType as ListingReport['targetType'],
        targetId: String(data.targetId),
        targetLabel: String(data.targetLabel),
        reporterId: String(data.reporterId),
        reason: String(data.reason),
        status: data.status as ListingReport['status'],
        adminNote: typeof data.adminNote === 'string' ? data.adminNote : null,
        createdAt: timestampToIso(data.createdAt),
        updatedAt: timestampToIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, REPORTS_COLLECTION);
  }
}

export async function updateReportStatus(
  reportId: string,
  status: ListingReport['status'],
  adminNote: string
): Promise<void> {
  if (!isValidFirestoreId(reportId)) return;
  const path = `${REPORTS_COLLECTION}/${reportId}`;
  try {
    await updateDoc(doc(db, REPORTS_COLLECTION, reportId), {
      status,
      adminNote: clampString(adminNote, FIRESTORE_MAX_LENGTHS.moderatorNote),
      updatedAt: serverTimestamp(),
    });
    await writeAuditLog(`report.${status}`, path);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/* ---------------- Buyer-Seller Enquiries & Messages ---------------- */

function mapDocToEnquiryMessage(data: Record<string, unknown>, id: string): EnquiryMessage {
  return {
    id: typeof data.id === 'string' ? data.id : id,
    senderId: String(data.senderId ?? ''),
    senderLabel: String(data.senderLabel ?? 'User'),
    senderRole:
      data.senderRole === 'seller' || data.senderRole === 'admin' ? data.senderRole : 'buyer',
    text: String(data.text ?? ''),
    sentAt: timestampToIso(data.createdAt),
  };
}

function mapDocToEnquiry(
  data: Record<string, unknown>,
  subMessages?: EnquiryMessage[]
): EnquiryThread {
  const fallbackMessages = Array.isArray(data.messages) ? (data.messages as EnquiryMessage[]) : [];
  return {
    id: String(data.id),
    phoneId: String(data.phoneId),
    phoneTitle: String(data.phoneTitle),
    buyerId: String(data.buyerId),
    buyerName: String(data.buyerName),
    sellerId: String(data.sellerId),
    sellerName: String(data.sellerName),
    isDemoListing: Boolean(data.isDemoListing),
    status: data.status as EnquiryThread['status'],
    lastMessage: String(data.lastMessage),
    messages:
      subMessages && subMessages.length > 0 ? subMessages : fallbackMessages,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function createEnquiryThread(input: {
  phone: PhoneListing;
  buyerName: string;
  messageText: string;
}): Promise<EnquiryThread> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in with Google to message a seller.');
  const id = makeId('enq');
  const msgId = makeId('msg');
  const text = clampString(input.messageText, FIRESTORE_MAX_LENGTHS.enquiryMessage);
  const cleanLabel = clampString(input.buyerName || 'Buyer', 80);
  const nowIso = new Date().toISOString();
  const initialMsg: EnquiryMessage = {
    id: msgId,
    senderId: uid,
    senderLabel: cleanLabel,
    senderRole: 'buyer',
    text,
    sentAt: nowIso,
  };
  const parentDocData = {
    id,
    phoneId: isValidFirestoreId(input.phone.id) ? input.phone.id : 'phone',
    phoneTitle: clampString(input.phone.title, FIRESTORE_MAX_LENGTHS.title),
    buyerId: uid,
    buyerName: clampString(input.buyerName || 'Buyer', 120),
    sellerId: isValidFirestoreId(input.phone.seller.id) ? input.phone.seller.id : 'mobix_direct',
    sellerName: clampString(input.phone.seller.displayName, 120),
    isDemoListing: Boolean(input.phone.isDemo || input.phone.isMockData),
    status: 'open' as const,
    lastMessage: text,
    messages: [] as EnquiryMessage[],
  };
  const path = `${ENQUIRIES_COLLECTION}/${id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, ENQUIRIES_COLLECTION, id), {
      ...parentDocData,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, ENQUIRIES_COLLECTION, id, 'messages', msgId), {
      id: msgId,
      senderId: uid,
      senderLabel: cleanLabel,
      senderRole: 'buyer',
      text,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      ...parentDocData,
      messages: [initialMsg],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listEnquiriesForUser(
  userId: string,
  role: 'buyer' | 'seller' | 'admin'
): Promise<EnquiryThread[]> {
  if (!isValidFirestoreId(userId)) return [];
  try {
    const q =
      role === 'admin'
        ? query(collection(db, ENQUIRIES_COLLECTION), limit(50))
        : query(
            collection(db, ENQUIRIES_COLLECTION),
            where(role === 'seller' ? 'sellerId' : 'buyerId', '==', userId),
            limit(50)
          );
    const snap = await getDocs(q);
    const threads = await Promise.all(
      snap.docs.map(async (threadDoc) => {
        const data = threadDoc.data() as Record<string, unknown>;
        try {
          const msgsSnap = await getDocs(
            query(
              collection(db, ENQUIRIES_COLLECTION, threadDoc.id, 'messages'),
              orderBy('createdAt', 'asc'),
              limit(100)
            )
          );
          const subMessages = msgsSnap.docs.map((m) =>
            mapDocToEnquiryMessage(m.data() as Record<string, unknown>, m.id)
          );
          return mapDocToEnquiry(data, subMessages);
        } catch {
          return mapDocToEnquiry(data);
        }
      })
    );
    return threads.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function replyToEnquiry(
  thread: EnquiryThread,
  senderRole: 'buyer' | 'seller' | 'admin',
  senderLabel: string,
  text: string
): Promise<EnquiryThread> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required to send messages.');
  const msgId = makeId('msg');
  const cleanText = clampString(text, FIRESTORE_MAX_LENGTHS.enquiryMessage);
  const cleanLabel = clampString(senderLabel, 80);
  const nowIso = new Date().toISOString();
  const msg: EnquiryMessage = {
    id: msgId,
    senderId: uid,
    senderLabel: cleanLabel,
    senderRole,
    text: cleanText,
    sentAt: nowIso,
  };
  const nextStatus: EnquiryThread['status'] = senderRole === 'seller' ? 'replied' : thread.status;
  const path = `${ENQUIRIES_COLLECTION}/${thread.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, ENQUIRIES_COLLECTION, thread.id, 'messages', msgId), {
      id: msgId,
      senderId: uid,
      senderLabel: cleanLabel,
      senderRole,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, ENQUIRIES_COLLECTION, thread.id), {
      lastMessage: cleanText,
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      ...thread,
      messages: [...thread.messages, msg],
      lastMessage: cleanText,
      status: nextStatus,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
