import crypto from 'node:crypto';
import type {
  CartItem,
  Order,
  OrderStatus,
  PaymentMethod,
  PaymentRecord,
  PaymentStatus,
  WishlistItem,
} from '../../../src/types/domain.ts';

// Ephemeral CSPRNG fallback when RAZORPAY_KEY_SECRET is unset (never hardcoded).
const EPHEMERAL_PAYMENT_SECRET = crypto.randomBytes(32).toString('hex');

function getPaymentSigningSecret(): string {
  const configured = process.env.RAZORPAY_KEY_SECRET?.trim() ?? '';
  if (configured.length >= 16) {
    return configured;
  }
  if (process.env.MOBIX_PAYMENT_MODE === 'live') {
    throw new Error('RAZORPAY_KEY_SECRET (>= 16 chars) is required when MOBIX_PAYMENT_MODE=live.');
  }
  return EPHEMERAL_PAYMENT_SECRET;
}

/**
 * Computes HMAC-SHA256 signature for gateway payment verification.
 * Server-side only; never expose secret to clients.
 */
export function computePaymentSignature(
  gatewayOrderRef: string,
  gatewayPaymentRef: string
): string {
  return crypto
    .createHmac('sha256', getPaymentSigningSecret())
    .update(`${gatewayOrderRef}|${gatewayPaymentRef}`)
    .digest('hex');
}

export function verifyPaymentSignature(
  gatewayOrderRef: string,
  gatewayPaymentRef: string,
  receivedSignature: string
): boolean {
  if (!receivedSignature || typeof receivedSignature !== 'string') return false;
  const expected = computePaymentSignature(gatewayOrderRef, gatewayPaymentRef);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const receivedBuf = Buffer.from(receivedSignature.trim(), 'utf8');
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export interface OrderRecordInternal {
  order: Order;
  /** True if order was created from the caller's cart and should clear it on payment confirmation. */
  fromCart: boolean;
  /** Tracks whether held stock has already been released to prevent double-restoring inventory. */
  stockReleased: boolean;
}

/**
 * In-memory wishlist, cart, order, and payment store for Stages 8-12.
 * Stage 13 replaces this with transactional PostgreSQL tables.
 * Strictly stores NO card numbers, CVVs, expiry dates, UPI PINs, or OTPs.
 */
export class OrdersStore {
  private readonly wishlists = new Map<string, Map<string, WishlistItem>>();
  private readonly carts = new Map<string, Map<string, CartItem>>();
  private readonly orders = new Map<string, OrderRecordInternal>();
  private readonly payments = new Map<string, PaymentRecord>();
  private orderSequence = 1000;

  clear(): void {
    this.wishlists.clear();
    this.carts.clear();
    this.orders.clear();
    this.payments.clear();
    this.orderSequence = 1000;
  }

  // --- Wishlist ---
  listWishlist(userId: string): WishlistItem[] {
    return Array.from(this.wishlists.get(userId)?.values() ?? []);
  }

  addToWishlist(userId: string, phoneId: string): WishlistItem {
    let map = this.wishlists.get(userId);
    if (!map) {
      map = new Map();
      this.wishlists.set(userId, map);
    }
    const existing = map.get(phoneId);
    if (existing) return existing;
    const item: WishlistItem = {
      id: `wsh_${crypto.randomUUID()}`,
      userId,
      phoneId,
      savedAt: new Date().toISOString(),
    };
    map.set(phoneId, item);
    return item;
  }

  removeFromWishlist(userId: string, phoneId: string): boolean {
    const map = this.wishlists.get(userId);
    if (!map) return false;
    return map.delete(phoneId);
  }

  // --- Cart ---
  listCart(userId: string): CartItem[] {
    return Array.from(this.carts.get(userId)?.values() ?? []);
  }

  upsertCartItem(userId: string, phoneId: string, quantity: number): CartItem {
    let map = this.carts.get(userId);
    if (!map) {
      map = new Map();
      this.carts.set(userId, map);
    }
    const existing = map.get(phoneId);
    const item: CartItem = {
      id: existing?.id ?? `crt_${crypto.randomUUID()}`,
      userId,
      phoneId,
      quantity,
      addedAt: existing?.addedAt ?? new Date().toISOString(),
    };
    map.set(phoneId, item);
    return item;
  }

  removeCartItem(userId: string, phoneId: string): boolean {
    const map = this.carts.get(userId);
    if (!map) return false;
    return map.delete(phoneId);
  }

  clearCart(userId: string): void {
    this.carts.delete(userId);
  }

  // --- Orders ---
  createOrder(input: Omit<Order, 'id' | 'orderNumber' | 'createdAt'>, fromCart: boolean): OrderRecordInternal {
    this.orderSequence += 1;
    const id = `ord_${crypto.randomUUID()}`;
    const order: Order = {
      ...input,
      id,
      orderNumber: `MX-${new Date().getUTCFullYear()}-${this.orderSequence}`,
      createdAt: new Date().toISOString(),
    };
    const record: OrderRecordInternal = { order, fromCart, stockReleased: false };
    this.orders.set(id, record);
    return record;
  }

  getOrderRecord(orderId: string): OrderRecordInternal | null {
    return this.orders.get(orderId) ?? null;
  }

  listOrdersByUser(userId: string): Order[] {
    return Array.from(this.orders.values())
      .filter((entry) => entry.order.userId === userId)
      .map((entry) => entry.order)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  listAllOrders(): Order[] {
    return Array.from(this.orders.values())
      .map((entry) => entry.order)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  appendOrderStatus(orderId: string, status: OrderStatus, note: string): Order | null {
    const entry = this.orders.get(orderId);
    if (!entry) return null;
    const now = new Date().toISOString();
    entry.order = {
      ...entry.order,
      status,
      deliveredAt: status === 'delivered' ? now : entry.order.deliveredAt,
      timeline: [...entry.order.timeline, { status, note, createdAt: now }],
    };
    return entry.order;
  }

  markStockReleased(orderId: string): void {
    const entry = this.orders.get(orderId);
    if (entry) entry.stockReleased = true;
  }

  // --- Payments ---
  createPaymentIntent(params: {
    orderId: string;
    method: PaymentMethod;
    amountMinor: number;
    currency: Order['total']['currency'];
    gateway: PaymentRecord['gateway'];
  }): PaymentRecord {
    const id = `pay_${crypto.randomUUID()}`;
    const prefix = params.gateway === 'test_sandbox' ? 'mobix_test_ord' : 'mobix_live_ord';
    const record: PaymentRecord = {
      id,
      orderId: params.orderId,
      reservationId: null,
      method: params.method,
      amount: { amountMinor: params.amountMinor, currency: params.currency },
      gateway: params.gateway,
      gatewayOrderRef: `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
      gatewayPaymentRef: null,
      status: 'pending',
      verifiedAt: null,
      createdAt: new Date().toISOString(),
    };
    this.payments.set(id, record);
    return record;
  }

  getPayment(paymentId: string): PaymentRecord | null {
    return this.payments.get(paymentId) ?? null;
  }

  findPaymentsByOrder(orderId: string): PaymentRecord[] {
    return Array.from(this.payments.values()).filter((p) => p.orderId === orderId);
  }

  updatePaymentStatus(
    paymentId: string,
    status: PaymentStatus,
    gatewayPaymentRef: string | null
  ): PaymentRecord | null {
    const existing = this.payments.get(paymentId);
    if (!existing) return null;
    const updated: PaymentRecord = {
      ...existing,
      status,
      gatewayPaymentRef: gatewayPaymentRef ?? existing.gatewayPaymentRef,
      verifiedAt: status === 'succeeded' || status === 'failed' ? new Date().toISOString() : null,
    };
    this.payments.set(paymentId, updated);
    return updated;
  }
}

export const ordersStore = new OrdersStore();
