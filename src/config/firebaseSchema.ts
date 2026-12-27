/**
 * Shared validation constants synchronized verbatim with firebase-blueprint.json and firestore.rules.
 */

export const FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const FIRESTORE_SLUG_REGEX = /^[a-z0-9-]+$/;
export const FIRESTORE_POSTAL_REGEX = /^[a-zA-Z0-9\s-]+$/;

export const FIRESTORE_MAX_LENGTHS = {
  id: 128,
  slug: 160,
  brand: 64,
  model: 120,
  title: 160,
  color: 64,
  subtitle: 300,
  targetUrl: 256,
  fullName: 120,
  email: 254,
  phoneNumber: 32,
  locale: 16,
  orderNumber: 64,
  postalCode: 16,
  gatewayOrderRef: 128,
  conditionNotes: 1000,
  moderatorNote: 500,
  oldDeviceSummary: 500,
  returnReason: 1000,
  resolutionNote: 500,
  authorLabel: 64,
  reviewComment: 1000,
  ticketSubject: 160,
  ticketMessage: 2000,
  auditAction: 120,
  auditTargetPath: 256,
  businessName: 120,
  businessAddress: 300,
  shopDetails: 500,
  location: 120,
  description: 1200,
  variant: 120,
  accessories: 300,
  enquiryMessage: 1500,
  reportReason: 600,
  docRef: 256,
  photoUrl: 512,
  bio: 400,
  dispatchNote: 200,
  responseTime: 80,
  returnPolicyNote: 300,
  storeHours: 160,
  pickupLocation: 200,
  gstin: 15,
  maskedPayoutRef: 80,
  addressLabel: 40,
  addressLine: 200,
  landmark: 120,
  city: 80,
  state: 80,
  department: 80,
  timezone: 64,
  defaultDashboardTab: 40,
  preferredLanguage: 16,
  maxSavedAddresses: 5,
  maxPreferredBrands: 8,
  maxMediaItems: 10,
  maxOrderItems: 20,
  maxCartQuantity: 10,
} as const;

export const FIRESTORE_BOOTSTRAPPED_ADMIN_EMAIL = 'zmulla173@gmail.com';

export function isValidFirestoreId(value: string): boolean {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= FIRESTORE_MAX_LENGTHS.id &&
    FIRESTORE_ID_REGEX.test(value)
  );
}

export function isValidFirestoreSlug(value: string): boolean {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= FIRESTORE_MAX_LENGTHS.slug &&
    FIRESTORE_SLUG_REGEX.test(value)
  );
}

export function clampString(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}
