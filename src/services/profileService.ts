import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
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
  FIRESTORE_POSTAL_REGEX,
  isValidFirestoreId,
} from '../config/firebaseSchema.ts';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase.ts';
import type {
  AdminAlertPrefs,
  AdminProfileRecord,
  BudgetRangeInr,
  CountryCode,
  Order,
  SavedAddress,
  SellerPayoutMethod,
  SellerProfileRecord,
  UserNotificationPrefs,
  UserProfile,
} from '../types/domain.ts';
import { UserRole } from '../types/roles.ts';
import { timestampToIso } from './firestorePayload.ts';

const USERS_COLLECTION = 'users';
const ADDRESSES_SUBCOLLECTION = 'addresses';
const SELLER_PROFILES_COLLECTION = 'sellerProfiles';
const ADMIN_PROFILES_COLLECTION = 'adminProfiles';
const AUDIT_COLLECTION = 'auditLogs';

const INDIAN_PHONE_REGEX = /^(?:\+91[\s-]?)?[6-9]\d{9}$/;
const GENERAL_PHONE_REGEX = /^[+\d\s-]{8,20}$/;
const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const RAW_BANK_OR_CARD_DIGITS_REGEX = /\b\d{9,18}\b/;

export function validateIndianOrGeneralPhone(value: string, required: boolean): string | null {
  const clean = value.trim();
  if (!clean) return required ? 'Enter a valid phone number.' : null;
  const compact = clean.replace(/[\s-]/g, '');
  if (compact.startsWith('+91') || /^[6-9]\d{9}$/.test(compact)) {
    return INDIAN_PHONE_REGEX.test(clean)
      ? null
      : 'Enter a valid 10-digit Indian mobile number (e.g. +91 98765 43210).';
  }
  return GENERAL_PHONE_REGEX.test(clean) ? null : 'Enter a valid phone number (8–20 digits).';
}

export function validatePostalCode(value: string): string | null {
  const clean = value.trim();
  if (clean.length < 4 || clean.length > FIRESTORE_MAX_LENGTHS.postalCode) {
    return 'Enter a valid PIN / postal code (4–16 characters).';
  }
  if (!FIRESTORE_POSTAL_REGEX.test(clean)) {
    return 'Postal code can only contain letters, numbers, spaces, and hyphens.';
  }
  if (/^\d+$/.test(clean) && clean.length !== 6) {
    return 'Indian PIN codes must be exactly 6 digits.';
  }
  return null;
}

export function validateGstin(value: string): string | null {
  const clean = value.trim().toUpperCase();
  if (!clean) return null;
  if (!GSTIN_REGEX.test(clean)) {
    return 'Enter a valid 15-character GSTIN (e.g. 27ABCDE1234F1Z5) or leave blank.';
  }
  return null;
}

export function validateMaskedPayoutRef(
  method: SellerPayoutMethod | null,
  value: string
): string | null {
  const clean = value.trim();
  if (!clean) return null;
  if (RAW_BANK_OR_CARD_DIGITS_REGEX.test(clean.replace(/[\s-]/g, ''))) {
    return 'For security, do not enter full bank account or card numbers. Use only a masked reference (e.g. XXXX-4821) or UPI handle.';
  }
  if (method === 'upi' && !clean.includes('@')) {
    return 'Enter a valid masked UPI handle (e.g. sh***@okaxis or shopname@upi).';
  }
  if (clean.length > FIRESTORE_MAX_LENGTHS.maskedPayoutRef) {
    return `Keep payout reference under ${FIRESTORE_MAX_LENGTHS.maskedPayoutRef} characters.`;
  }
  return null;
}

/* ---------------- Buyer / Base User Profile ---------------- */

export async function getUserProfileDoc(uid: string): Promise<UserProfile | null> {
  if (!isValidFirestoreId(uid)) return null;
  try {
    const snap = await getDoc(doc(db, USERS_COLLECTION, uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const rawPrefs = data.notificationPrefs as Record<string, unknown> | undefined;
    const rawBrands = Array.isArray(data.preferredBrands) ? data.preferredBrands : [];
    return {
      id: String(data.id ?? uid),
      fullName: String(data.fullName ?? 'Mobix User'),
      email: String(data.email ?? ''),
      phoneNumber: typeof data.phoneNumber === 'string' ? data.phoneNumber : null,
      role: (data.role ?? UserRole.BUYER) as UserRole,
      countryCode: (data.countryCode ?? 'IN') as CountryCode,
      locale: String(data.locale ?? 'en-IN'),
      consentAt: data.consentAt ? timestampToIso(data.consentAt) : null,
      isActive: data.isActive !== false,
      createdAt: timestampToIso(data.createdAt),
      updatedAt: data.updatedAt ? timestampToIso(data.updatedAt) : undefined,
      photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : null,
      alternatePhone: typeof data.alternatePhone === 'string' ? data.alternatePhone : null,
      preferredLanguage:
        typeof data.preferredLanguage === 'string' ? data.preferredLanguage : 'en-IN',
      preferredBrands: rawBrands
        .filter((b): b is string => typeof b === 'string' && b.trim().length > 0)
        .slice(0, FIRESTORE_MAX_LENGTHS.maxPreferredBrands),
      budgetRangeInr:
        typeof data.budgetRangeInr === 'string'
          ? (data.budgetRangeInr as BudgetRangeInr)
          : 'any',
      notificationPrefs: {
        orderUpdates: rawPrefs?.orderUpdates !== false,
        priceAlerts: Boolean(rawPrefs?.priceAlerts),
        marketing: Boolean(rawPrefs?.marketing),
      },
      lastSignInAt: data.lastSignInAt ? timestampToIso(data.lastSignInAt) : null,
      deletionRequestedAt: data.deletionRequestedAt
        ? timestampToIso(data.deletionRequestedAt)
        : null,
    };
  } catch {
    return null;
  }
}

export async function saveBuyerProfile(
  uid: string,
  input: {
    fullName: string;
    phoneNumber: string;
    alternatePhone: string;
    countryCode: CountryCode;
    locale: string;
    preferredLanguage: string;
    preferredBrands: string[];
    budgetRangeInr: BudgetRangeInr;
    notificationPrefs: UserNotificationPrefs;
    photoUrl?: string | null;
  }
): Promise<void> {
  if (!isValidFirestoreId(uid)) throw new Error('Invalid user session.');
  const path = `${USERS_COLLECTION}/${uid}`;
  const cleanBrands = Array.from(
    new Set(
      input.preferredBrands
        .map((b) => clampString(b, 64))
        .filter((b) => b.length > 0)
    )
  ).slice(0, FIRESTORE_MAX_LENGTHS.maxPreferredBrands);

  try {
    await updateDoc(doc(db, USERS_COLLECTION, uid), {
      fullName: clampString(input.fullName, FIRESTORE_MAX_LENGTHS.fullName) || 'Mobix User',
      phoneNumber: input.phoneNumber.trim()
        ? clampString(input.phoneNumber, FIRESTORE_MAX_LENGTHS.phoneNumber)
        : null,
      alternatePhone: input.alternatePhone.trim()
        ? clampString(input.alternatePhone, FIRESTORE_MAX_LENGTHS.phoneNumber)
        : null,
      countryCode: input.countryCode,
      locale: clampString(input.locale, FIRESTORE_MAX_LENGTHS.locale) || 'en-IN',
      preferredLanguage:
        clampString(input.preferredLanguage, FIRESTORE_MAX_LENGTHS.preferredLanguage) || 'en-IN',
      preferredBrands: cleanBrands,
      budgetRangeInr: input.budgetRangeInr,
      notificationPrefs: {
        orderUpdates: Boolean(input.notificationPrefs.orderUpdates),
        priceAlerts: Boolean(input.notificationPrefs.priceAlerts),
        marketing: Boolean(input.notificationPrefs.marketing),
      },
      photoUrl:
        input.photoUrl && !input.photoUrl.startsWith('data:')
          ? clampString(input.photoUrl, FIRESTORE_MAX_LENGTHS.photoUrl)
          : null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function requestAccountDeletion(uid: string): Promise<void> {
  if (!isValidFirestoreId(uid)) throw new Error('Invalid user session.');
  const path = `${USERS_COLLECTION}/${uid}`;
  try {
    await updateDoc(doc(db, USERS_COLLECTION, uid), {
      deletionRequestedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function touchLastSignIn(uid: string): Promise<void> {
  if (!isValidFirestoreId(uid)) return;
  try {
    await updateDoc(doc(db, USERS_COLLECTION, uid), {
      lastSignInAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-blocking audit timestamp update.
  }
}

/* ---------------- Saved Delivery Addresses Subcollection ---------------- */

function mapDocToAddress(data: Record<string, unknown>): SavedAddress {
  return {
    id: String(data.id),
    label: String(data.label ?? 'Home'),
    recipientName: String(data.recipientName ?? ''),
    phoneNumber: String(data.phoneNumber ?? ''),
    line1: String(data.line1 ?? ''),
    line2: typeof data.line2 === 'string' ? data.line2 : null,
    landmark: typeof data.landmark === 'string' ? data.landmark : null,
    city: String(data.city ?? ''),
    state: String(data.state ?? ''),
    postalCode: String(data.postalCode ?? ''),
    isDefault: Boolean(data.isDefault),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function listSavedAddresses(uid: string): Promise<SavedAddress[]> {
  if (!isValidFirestoreId(uid)) return [];
  try {
    const snap = await getDocs(
      query(collection(db, USERS_COLLECTION, uid, ADDRESSES_SUBCOLLECTION), limit(10))
    );
    return snap.docs
      .map((d) => mapDocToAddress(d.data() as Record<string, unknown>))
      .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || b.updatedAt.localeCompare(a.updatedAt));
  } catch {
    return [];
  }
}

export async function saveAddress(
  uid: string,
  input: {
    id?: string;
    label: string;
    recipientName: string;
    phoneNumber: string;
    line1: string;
    line2?: string;
    landmark?: string;
    city: string;
    state: string;
    postalCode: string;
    isDefault: boolean;
  },
  existingList: readonly SavedAddress[]
): Promise<SavedAddress> {
  if (!isValidFirestoreId(uid)) throw new Error('Sign in with Google to save addresses.');
  const isNew = !input.id || !isValidFirestoreId(input.id);
  if (isNew && existingList.length >= FIRESTORE_MAX_LENGTHS.maxSavedAddresses) {
    throw new Error(`You can save up to ${FIRESTORE_MAX_LENGTHS.maxSavedAddresses} delivery addresses.`);
  }
  const addressId = isNew
    ? `addr_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
    : (input.id as string);
  const path = `${USERS_COLLECTION}/${uid}/${ADDRESSES_SUBCOLLECTION}/${addressId}`;

  const payload = {
    id: addressId,
    label: clampString(input.label, FIRESTORE_MAX_LENGTHS.addressLabel) || 'Home',
    recipientName: clampString(input.recipientName, FIRESTORE_MAX_LENGTHS.fullName),
    phoneNumber: clampString(input.phoneNumber, FIRESTORE_MAX_LENGTHS.phoneNumber),
    line1: clampString(input.line1, FIRESTORE_MAX_LENGTHS.addressLine),
    line2: input.line2?.trim()
      ? clampString(input.line2, FIRESTORE_MAX_LENGTHS.addressLine)
      : null,
    landmark: input.landmark?.trim()
      ? clampString(input.landmark, FIRESTORE_MAX_LENGTHS.landmark)
      : null,
    city: clampString(input.city, FIRESTORE_MAX_LENGTHS.city),
    state: clampString(input.state, FIRESTORE_MAX_LENGTHS.state),
    postalCode: clampString(input.postalCode, FIRESTORE_MAX_LENGTHS.postalCode),
    isDefault: Boolean(input.isDefault || existingList.length === 0),
  };

  try {
    const batch = writeBatch(db);
    if (payload.isDefault) {
      for (const other of existingList) {
        if (other.id !== addressId && other.isDefault) {
          batch.update(doc(db, USERS_COLLECTION, uid, ADDRESSES_SUBCOLLECTION, other.id), {
            isDefault: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    const targetRef = doc(db, USERS_COLLECTION, uid, ADDRESSES_SUBCOLLECTION, addressId);
    if (isNew) {
      batch.set(targetRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(targetRef, {
        label: payload.label,
        recipientName: payload.recipientName,
        phoneNumber: payload.phoneNumber,
        line1: payload.line1,
        line2: payload.line2,
        landmark: payload.landmark,
        city: payload.city,
        state: payload.state,
        postalCode: payload.postalCode,
        isDefault: payload.isDefault,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    const now = new Date().toISOString();
    return {
      ...payload,
      createdAt: now,
      updatedAt: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteAddress(uid: string, addressId: string): Promise<void> {
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(addressId)) return;
  const path = `${USERS_COLLECTION}/${uid}/${ADDRESSES_SUBCOLLECTION}/${addressId}`;
  try {
    await deleteDoc(doc(db, USERS_COLLECTION, uid, ADDRESSES_SUBCOLLECTION, addressId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function setDefaultAddress(
  uid: string,
  addressId: string,
  existingList: readonly SavedAddress[]
): Promise<void> {
  if (!isValidFirestoreId(uid) || !isValidFirestoreId(addressId)) return;
  const path = `${USERS_COLLECTION}/${uid}/${ADDRESSES_SUBCOLLECTION}/${addressId}`;
  try {
    const batch = writeBatch(db);
    for (const addr of existingList) {
      const nextDefault = addr.id === addressId;
      if (addr.isDefault !== nextDefault) {
        batch.update(doc(db, USERS_COLLECTION, uid, ADDRESSES_SUBCOLLECTION, addr.id), {
          isDefault: nextDefault,
          updatedAt: serverTimestamp(),
        });
      }
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function exportBuyerDataJson(
  uid: string,
  orders: readonly Order[]
): Promise<string> {
  const [profile, addresses] = await Promise.all([
    getUserProfileDoc(uid),
    listSavedAddresses(uid),
  ]);
  const bundle = {
    exportedAt: new Date().toISOString(),
    notice: 'DPDP Act 2023 personal data export scoped strictly to your account.',
    profile,
    savedAddresses: addresses,
    orders,
  };
  return JSON.stringify(bundle, null, 2);
}

/* ---------------- Seller Profile Details ---------------- */

export async function saveSellerProfileDetails(
  uid: string,
  existing: SellerProfileRecord,
  input: {
    fullName: string;
    contactNumber: string;
    cityLocation: string;
    publicDisplayName: string;
    bio: string;
    dispatchNote: string;
    responseTime: string;
    returnPolicyNote: string;
    businessName?: string;
    businessAddress?: string;
    shopDetails?: string;
    verificationDocRef?: string;
    gstin?: string;
    storeHours?: string;
    pickupLocation?: string;
    supportEmail?: string;
    supportPhone?: string;
    payoutMethod: SellerPayoutMethod | null;
    maskedPayoutRef: string;
  }
): Promise<void> {
  if (!isValidFirestoreId(uid)) throw new Error('Invalid seller session.');
  const path = `${SELLER_PROFILES_COLLECTION}/${uid}`;
  const isBusiness = existing.sellerType === 'business_seller';
  const payoutChanged =
    (input.payoutMethod ?? null) !== (existing.payoutMethod ?? null) ||
    input.maskedPayoutRef.trim() !== (existing.maskedPayoutRef ?? '').trim();

  const updatePayload: Record<string, unknown> = {
    fullName: clampString(input.fullName, FIRESTORE_MAX_LENGTHS.fullName),
    contactNumber: clampString(input.contactNumber, FIRESTORE_MAX_LENGTHS.phoneNumber),
    cityLocation: clampString(input.cityLocation, FIRESTORE_MAX_LENGTHS.location),
    publicDisplayName: input.publicDisplayName.trim()
      ? clampString(input.publicDisplayName, FIRESTORE_MAX_LENGTHS.fullName)
      : null,
    bio: input.bio.trim() ? clampString(input.bio, FIRESTORE_MAX_LENGTHS.bio) : null,
    dispatchNote: input.dispatchNote.trim()
      ? clampString(input.dispatchNote, FIRESTORE_MAX_LENGTHS.dispatchNote)
      : null,
    responseTime: input.responseTime.trim()
      ? clampString(input.responseTime, FIRESTORE_MAX_LENGTHS.responseTime)
      : null,
    returnPolicyNote: input.returnPolicyNote.trim()
      ? clampString(input.returnPolicyNote, FIRESTORE_MAX_LENGTHS.returnPolicyNote)
      : null,
    payoutMethod: input.payoutMethod,
    maskedPayoutRef: input.maskedPayoutRef.trim()
      ? clampString(input.maskedPayoutRef, FIRESTORE_MAX_LENGTHS.maskedPayoutRef)
      : null,
    payoutStatus: payoutChanged ? 'unverified' : (existing.payoutStatus ?? 'unverified'),
    updatedAt: serverTimestamp(),
  };

  if (isBusiness) {
    updatePayload.businessName = input.businessName?.trim()
      ? clampString(input.businessName, FIRESTORE_MAX_LENGTHS.businessName)
      : existing.businessName;
    updatePayload.businessAddress = input.businessAddress?.trim()
      ? clampString(input.businessAddress, FIRESTORE_MAX_LENGTHS.businessAddress)
      : existing.businessAddress;
    updatePayload.shopDetails = input.shopDetails?.trim()
      ? clampString(input.shopDetails, FIRESTORE_MAX_LENGTHS.shopDetails)
      : null;
    updatePayload.verificationDocRef = input.verificationDocRef?.trim()
      ? clampString(input.verificationDocRef, FIRESTORE_MAX_LENGTHS.docRef)
      : null;
    updatePayload.gstin = input.gstin?.trim()
      ? clampString(input.gstin.trim().toUpperCase(), FIRESTORE_MAX_LENGTHS.gstin)
      : null;
    updatePayload.storeHours = input.storeHours?.trim()
      ? clampString(input.storeHours, FIRESTORE_MAX_LENGTHS.storeHours)
      : null;
    updatePayload.pickupLocation = input.pickupLocation?.trim()
      ? clampString(input.pickupLocation, FIRESTORE_MAX_LENGTHS.pickupLocation)
      : null;
    updatePayload.supportEmail = input.supportEmail?.trim()
      ? clampString(input.supportEmail, FIRESTORE_MAX_LENGTHS.email)
      : null;
    updatePayload.supportPhone = input.supportPhone?.trim()
      ? clampString(input.supportPhone, FIRESTORE_MAX_LENGTHS.phoneNumber)
      : null;
  }

  try {
    await updateDoc(doc(db, SELLER_PROFILES_COLLECTION, uid), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/* ---------------- Admin Profile Preferences ---------------- */

const DEFAULT_ADMIN_ALERTS: AdminAlertPrefs = {
  sellerApprovals: true,
  reportsQueue: true,
  systemHealth: true,
};

export async function getAdminProfile(uid: string): Promise<AdminProfileRecord | null> {
  if (!isValidFirestoreId(uid)) return null;
  try {
    const snap = await getDoc(doc(db, ADMIN_PROFILES_COLLECTION, uid));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    const rawAlerts = data.alertPrefs as Record<string, unknown> | undefined;
    return {
      id: String(data.id ?? uid),
      userId: String(data.userId ?? uid),
      contactNumber: typeof data.contactNumber === 'string' ? data.contactNumber : null,
      department: typeof data.department === 'string' ? data.department : null,
      timezone: typeof data.timezone === 'string' ? data.timezone : 'Asia/Kolkata',
      defaultDashboardTab:
        typeof data.defaultDashboardTab === 'string' ? data.defaultDashboardTab : 'overview',
      alertPrefs: {
        sellerApprovals: rawAlerts?.sellerApprovals !== false,
        reportsQueue: rawAlerts?.reportsQueue !== false,
        systemHealth: rawAlerts?.systemHealth !== false,
      },
      createdAt: timestampToIso(data.createdAt),
      updatedAt: timestampToIso(data.updatedAt),
    };
  } catch {
    return null;
  }
}

export async function saveAdminProfile(
  uid: string,
  input: {
    contactNumber: string;
    department: string;
    timezone: string;
    defaultDashboardTab: string;
    alertPrefs: AdminAlertPrefs;
  },
  isNew: boolean
): Promise<AdminProfileRecord> {
  if (!isValidFirestoreId(uid) || !auth.currentUser) {
    throw new Error('Verified admin sign-in required.');
  }
  const path = `${ADMIN_PROFILES_COLLECTION}/${uid}`;
  const payload = {
    id: uid,
    userId: uid,
    contactNumber: input.contactNumber.trim()
      ? clampString(input.contactNumber, FIRESTORE_MAX_LENGTHS.phoneNumber)
      : null,
    department: input.department.trim()
      ? clampString(input.department, FIRESTORE_MAX_LENGTHS.department)
      : null,
    timezone: clampString(input.timezone, FIRESTORE_MAX_LENGTHS.timezone) || 'Asia/Kolkata',
    defaultDashboardTab:
      clampString(input.defaultDashboardTab, FIRESTORE_MAX_LENGTHS.defaultDashboardTab) ||
      'overview',
    alertPrefs: {
      sellerApprovals: Boolean(input.alertPrefs.sellerApprovals ?? DEFAULT_ADMIN_ALERTS.sellerApprovals),
      reportsQueue: Boolean(input.alertPrefs.reportsQueue ?? DEFAULT_ADMIN_ALERTS.reportsQueue),
      systemHealth: Boolean(input.alertPrefs.systemHealth ?? DEFAULT_ADMIN_ALERTS.systemHealth),
    },
  };
  try {
    if (isNew) {
      await setDoc(doc(db, ADMIN_PROFILES_COLLECTION, uid), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, ADMIN_PROFILES_COLLECTION, uid), {
        contactNumber: payload.contactNumber,
        department: payload.department,
        timezone: payload.timezone,
        defaultDashboardTab: payload.defaultDashboardTab,
        alertPrefs: payload.alertPrefs,
        updatedAt: serverTimestamp(),
      });
    }
    const now = new Date().toISOString();
    return { ...payload, createdAt: now, updatedAt: now };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function countRecentAuditLogs(): Promise<number> {
  try {
    const snap = await getCountFromServer(collection(db, AUDIT_COLLECTION));
    return snap.data().count;
  } catch {
    return 0;
  }
}

export async function countSellerListingsSummary(sellerId: string): Promise<{
  total: number;
  live: number;
  pending: number;
}> {
  if (!isValidFirestoreId(sellerId)) return { total: 0, live: 0, pending: 0 };
  try {
    const snap = await getDocs(
      query(collection(db, 'phones'), where('sellerId', '==', sellerId), limit(50))
    );
    let total = 0;
    let live = 0;
    let pending = 0;
    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      total += 1;
      if (data.status === 'available') live += 1;
      if (data.status === 'pending_review') pending += 1;
    }
    return { total, live, pending };
  } catch {
    return { total: 0, live: 0, pending: 0 };
  }
}
