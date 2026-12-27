import type { UserRole } from './roles.ts';

/**
 * Shared Mobix domain models.
 * Mirrors docs/database-schema.md so Stage 3-12 mock adapters and Stage 13 PostgreSQL align cleanly.
 */

export type CurrencyCode = 'INR' | 'USD' | 'GBP' | 'AED' | 'SGD';
export type CountryCode = 'IN' | 'US' | 'GB' | 'AE' | 'SG';

export interface Money {
  /** Integer minor units (paise for INR, cents for USD). Never floating point. */
  amountMinor: number;
  currency: CurrencyCode;
}

export interface CountryConfig {
  code: CountryCode;
  name: string;
  currency: CurrencyCode;
  currencySymbol: string;
  locale: string;
  postalCodeLabel: string;
  isLaunched: boolean;
}

export interface TbdValue<T = unknown> {
  status: 'TBD';
  value: T | null;
  label: string;
  referenceId: string;
}

export type ListingType = 'new' | 'used' | 'refurbished';
export type ConditionGrade = 'mint' | 'excellent' | 'good' | 'fair' | 'ungraded';
export type BatterySource =
  | 'manufacturer_diagnostic'
  | 'inspection_partner'
  | 'seller_declared'
  | 'unverified';

export type ListingStatus =
  | 'draft'
  | 'pending_review'
  | 'available'
  | 'reserved'
  | 'sold'
  | 'rejected'
  | 'archived';

export interface BatteryInfo {
  /** Null when not measured or unverified. */
  healthPct: number | null;
  source: BatterySource;
  verifiedAt: string | null;
}

export interface WarrantyInfo {
  /** Null while warranty terms remain TBD or unspecified. */
  durationMonths: number | null;
  provider: 'manufacturer' | 'mobix' | 'seller' | 'none' | 'tbd';
  summary: string;
}

export interface PhoneMedia {
  id: string;
  phoneId: string;
  mediaType: 'photo' | 'video';
  url: string;
  altText: string;
  sortOrder: number;
  isPrimary: boolean;
}

export interface SellerSummary {
  id: string;
  displayName: string;
  sellerType: 'individual' | 'business' | 'mobix_direct';
  isVerified: boolean;
}

export interface PhoneListing {
  id: string;
  slug: string;
  brand: string;
  model: string;
  title: string;
  listingType: ListingType;
  conditionGrade: ConditionGrade;
  ramGb: number;
  storageGb: number;
  color: string;
  specs: Record<string, string>;
  battery: BatteryInfo;
  warranty: WarrantyInfo;
  price: Money;
  countryCode: CountryCode;
  stockQty: number;
  status: ListingStatus;
  seller: SellerSummary;
  media: PhoneMedia[];
  /** Optional rich listing fields used by Seller ListingForm & marketplace views. */
  variant?: string;
  description?: string;
  originalPriceMinor?: number | null;
  isNegotiable?: boolean;
  batteryCapacityMah?: number | null;
  location?: string;
  purchaseDate?: string | null;
  accessories?: string;
  deliveryMode?: 'pickup' | 'delivery' | 'both';
  /** True only for Stage 3-12 mock/fixture or demoListings records. Never true on live real seller records. */
  isMockData?: boolean;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UserNotificationPrefs {
  orderUpdates: boolean;
  priceAlerts: boolean;
  marketing: boolean;
}

export type BudgetRangeInr = 'any' | 'under_25k' | '25k_50k' | '50k_80k' | 'above_80k';

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  phoneNumber: string | null;
  role: UserRole;
  countryCode: CountryCode;
  locale: string;
  consentAt: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt?: string;
  photoUrl?: string | null;
  alternatePhone?: string | null;
  preferredLanguage?: string | null;
  preferredBrands?: string[];
  budgetRangeInr?: BudgetRangeInr | null;
  notificationPrefs?: UserNotificationPrefs;
  lastSignInAt?: string | null;
  deletionRequestedAt?: string | null;
}

export interface SavedAddress {
  id: string;
  label: string;
  recipientName: string;
  phoneNumber: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  postalCode: string;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SellerVerification {
  id: string;
  userId: string;
  sellerType: 'individual' | 'business';
  businessName: string | null;
  kycStatus: 'pending' | 'verified' | 'rejected' | 'needs_info';
  rejectionReason: string | null;
  verifiedAt: string | null;
}

export interface CartItem {
  id: string;
  userId: string;
  phoneId: string;
  quantity: number;
  addedAt: string;
}

export interface WishlistItem {
  id: string;
  userId: string;
  phoneId: string;
  savedAt: string;
}

export type ReservationStatus = 'pending' | 'active' | 'completed' | 'cancelled' | 'expired';

export interface Reservation {
  id: string;
  userId: string;
  phoneId: string;
  amount: Money;
  status: ReservationStatus;
  expiresAt: string | null;
  createdAt: string;
}

export type OrderStatus =
  | 'pending_payment'
  | 'confirmed'
  | 'packed'
  | 'shipped'
  | 'out_for_delivery'
  | 'delivered'
  | 'cancelled'
  | 'return_requested'
  | 'returned';

export interface OrderTimelineEvent {
  status: OrderStatus;
  note: string;
  createdAt: string;
}

export interface OrderItem {
  phoneId: string;
  titleSnapshot: string;
  unitPrice: Money;
  quantity: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  userId: string;
  reservationId: string | null;
  items: OrderItem[];
  postalCode: string;
  countryCode: CountryCode;
  subtotal: Money;
  shipping: Money | null;
  discount: Money;
  total: Money;
  status: OrderStatus;
  timeline: OrderTimelineEvent[];
  deliveredAt: string | null;
  createdAt: string;
}

export type PaymentMethod = 'upi' | 'card' | 'netbanking' | 'test';
export type PaymentStatus = 'pending' | 'succeeded' | 'failed' | 'refunded';

/**
 * Payment record. Strictly excludes card numbers, CVV, expiry, and UPI PINs (PCI DSS).
 */
export interface PaymentRecord {
  id: string;
  orderId: string | null;
  reservationId: string | null;
  method: PaymentMethod;
  amount: Money;
  gateway: 'razorpay' | 'test_sandbox';
  gatewayOrderRef: string;
  gatewayPaymentRef: string | null;
  status: PaymentStatus;
  verifiedAt: string | null;
  createdAt: string;
}

export type SellRequestStatus =
  | 'submitted'
  | 'under_review'
  | 'inspection_required'
  | 'approved'
  | 'rejected';

export interface SellRequest {
  id: string;
  sellerId: string;
  brand: string;
  model: string;
  ramGb: number;
  storageGb: number;
  conditionNotes: string;
  battery: BatteryInfo;
  expectedPrice: Money;
  estimatedPrice: Money | null;
  photoUrls: string[];
  status: SellRequestStatus;
  moderatorNote: string | null;
  createdPhoneId: string | null;
  createdAt: string;
}

export type ExchangeStatus =
  | 'estimated'
  | 'scheduled'
  | 'inspected'
  | 'final_offer_sent'
  | 'accepted'
  | 'declined'
  | 'completed'
  | 'cancelled';

export interface ExchangeRequest {
  id: string;
  userId: string;
  targetPhoneId: string | null;
  oldDeviceSummary: string;
  estimatedValue: Money | null;
  inspectionPartnerId: string | null;
  finalOffer: Money | null;
  status: ExchangeStatus;
  createdAt: string;
}

export type ReturnStatus =
  | 'requested'
  | 'under_review'
  | 'accepted'
  | 'rejected'
  | 'pickup_scheduled'
  | 'refunded';

export interface ReturnRequest {
  id: string;
  orderId: string;
  userId: string;
  reason: string;
  status: ReturnStatus;
  requestedAt: string;
  resolvedAt: string | null;
  resolutionNote: string | null;
}

export interface Review {
  id: string;
  phoneId: string;
  orderId: string;
  userId: string;
  authorLabel: string;
  rating: 1 | 2 | 3 | 4 | 5;
  comment: string;
  isVerifiedPurchase: boolean;
  status: 'pending' | 'published' | 'hidden';
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  userId: string;
  orderId: string | null;
  subject: string;
  status: 'open' | 'in_progress' | 'waiting_user' | 'resolved' | 'closed';
  assignedTo: string | null;
  createdAt: string;
}

export interface BannerItem {
  id: string;
  title: string;
  subtitle: string;
  targetUrl: string;
  bannerType: 'new_arrival' | 'new_launch';
  isActive: boolean;
  isMockData?: boolean;
}

export interface MaintenanceAccess {
  id: string;
  adminId: string;
  developerId: string;
  isActive: boolean;
  startedAt: string;
  endedAt: string | null;
}

export interface ChatToolConfirmation {
  confirmationId: string;
  toolName: string;
  summary: string;
  details: Record<string, string>;
  status: 'pending' | 'confirmed' | 'cancelled' | 'expired';
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  citations?: Array<{ documentTitle: string; sourcePath: string }>;
  pendingConfirmation?: ChatToolConfirmation;
  createdAt: string;
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  sourcePath: string;
  status: 'draft' | 'indexed' | 'failed' | 'deleted';
  chunkCount: number;
  uploadedBy: string;
  createdAt: string;
}

export interface ApiErrorPayload {
  code: string;
  message: string;
  requestId: string;
  details?: Record<string, unknown>;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  isMockData?: boolean;
}

export type SellerAccountKind = 'individual_seller' | 'business_seller';
export type SellerApprovalStatus = 'pending' | 'approved' | 'rejected' | 'needs_info';

export type SellerPayoutMethod = 'upi' | 'bank_transfer';
export type SellerPayoutStatus = 'unverified' | 'verified';

export interface SellerProfileRecord {
  id: string;
  userId: string;
  sellerType: SellerAccountKind;
  fullName: string;
  contactNumber: string;
  email: string;
  cityLocation: string;
  businessName: string | null;
  businessAddress: string | null;
  shopDetails: string | null;
  verificationDocRef: string | null;
  approvalStatus: SellerApprovalStatus;
  adminNote: string | null;
  subscriptionPlan: 'free' | 'starter' | 'pro' | null;
  publicDisplayName?: string | null;
  bio?: string | null;
  dispatchNote?: string | null;
  responseTime?: string | null;
  returnPolicyNote?: string | null;
  gstin?: string | null;
  storeHours?: string | null;
  pickupLocation?: string | null;
  supportEmail?: string | null;
  supportPhone?: string | null;
  payoutMethod?: SellerPayoutMethod | null;
  maskedPayoutRef?: string | null;
  payoutStatus?: SellerPayoutStatus | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminAlertPrefs {
  sellerApprovals: boolean;
  reportsQueue: boolean;
  systemHealth: boolean;
}

export interface AdminProfileRecord {
  id: string;
  userId: string;
  contactNumber: string | null;
  department: string | null;
  timezone: string;
  defaultDashboardTab: string;
  alertPrefs: AdminAlertPrefs;
  createdAt: string;
  updatedAt: string;
}

export interface EnquiryMessage {
  id?: string;
  senderId: string;
  senderLabel: string;
  senderRole: 'buyer' | 'seller' | 'admin';
  text: string;
  sentAt: string;
}

export interface EnquiryThread {
  id: string;
  phoneId: string;
  phoneTitle: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  isDemoListing: boolean;
  status: 'open' | 'replied' | 'closed';
  lastMessage: string;
  messages: EnquiryMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface ListingReport {
  id: string;
  targetType: 'listing' | 'user' | 'review';
  targetId: string;
  targetLabel: string;
  reporterId: string;
  reason: string;
  status: 'open' | 'reviewed' | 'resolved' | 'dismissed';
  adminNote: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PlatformSettings {
  demoModeEnabled: boolean;
  maintenanceEnabled: boolean;
  updatedBy: string | null;
  updatedAt: string;
}

export interface AuditLogEntry {
  id: string;
  actorId: string;
  action: string;
  targetPath: string;
  createdAt: string;
}

export type DashboardRoleView = 'customer' | 'business_seller' | 'individual_seller' | 'admin';

