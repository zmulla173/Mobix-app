import { Router } from 'express';
import {
  validateCheckoutAddress,
  validateIndianPinCode,
} from '../../../src/config/checkoutValidation.ts';
import { FEATURE_FLAGS, POLICIES_TBD } from '../../../src/config/policies.ts';
import { findForbiddenPaymentFields } from '../../../src/config/security.ts';
import type { CountryCode, CurrencyCode, OrderItem } from '../../../src/types/domain.ts';
import { hasPermission } from '../../../src/types/roles.ts';
import { requireAuth, requirePermission } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errors.ts';
import { auditStore } from '../audit/audit.store.ts';
import { catalogStore } from '../catalog/catalog.store.ts';
import { ordersStore } from './orders.store.ts';

export const cartOrdersRouter = Router();

const MAX_QTY_PER_LINE = 10;

function parseQuantity(raw: unknown): number | null {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isInteger(num) || num < 1 || num > MAX_QTY_PER_LINE) {
    return null;
  }
  return num;
}

// Public delivery PIN code format check (serviceability areas, courier & fees remain TBD-05).
cartOrdersRouter.get('/delivery/check', (req, res) => {
  const countryRaw = String(req.query.country ?? 'IN').toUpperCase();
  const postalCode = String(req.query.postalCode ?? '').trim();

  if (countryRaw !== 'IN') {
    res.json({
      country: countryRaw,
      postalCode,
      isFormatValid: null,
      serviceable: null,
      status: 'TBD',
      estimatedDays: null,
      shippingFee: null,
      note: 'International delivery rules are not launched yet [TBD].',
    });
    return;
  }

  const isFormatValid = validateIndianPinCode(postalCode);
  res.json({
    country: 'IN',
    postalCode,
    isFormatValid,
    serviceable: isFormatValid ? null : false,
    status: 'TBD',
    estimatedDays: null,
    shippingFee: null,
    note: isFormatValid
      ? POLICIES_TBD.deliverySlaAndFees.label
      : 'Enter a valid 6-digit Indian PIN code.',
  });
});

// --- Wishlist ---
cartOrdersRouter.get(
  '/wishlist',
  requireAuth,
  requirePermission('wishlist:manage_own'),
  (req, res) => {
    const items = ordersStore.listWishlist(req.auth!.userId);
    const enriched = items.map((item) => ({
      ...item,
      phone: catalogStore.getById(item.phoneId)?.phone ?? null,
    }));
    res.json({ items: enriched });
  }
);

cartOrdersRouter.post(
  '/wishlist',
  requireAuth,
  requirePermission('wishlist:manage_own'),
  (req, res, next) => {
    const phoneId = typeof req.body?.phoneId === 'string' ? req.body.phoneId.trim() : '';
    if (!phoneId) {
      next(new AppError(400, 'INVALID_PHONE_ID', 'phoneId is required.'));
      return;
    }
    const listing = catalogStore.getById(phoneId);
    if (!listing || listing.phone.status !== 'available') {
      next(new AppError(404, 'PHONE_NOT_FOUND', 'Available phone listing not found.'));
      return;
    }
    const item = ordersStore.addToWishlist(req.auth!.userId, phoneId);
    res.status(201).json({ item });
  }
);

cartOrdersRouter.delete(
  '/wishlist/:phoneId',
  requireAuth,
  requirePermission('wishlist:manage_own'),
  (req, res, next) => {
    const removed = ordersStore.removeFromWishlist(req.auth!.userId, req.params.phoneId);
    if (!removed) {
      next(new AppError(404, 'WISHLIST_ITEM_NOT_FOUND', 'Item was not in your wishlist.'));
      return;
    }
    res.json({ removed: true, phoneId: req.params.phoneId });
  }
);

// --- Cart ---
cartOrdersRouter.get(
  '/cart',
  requireAuth,
  requirePermission('cart:manage_own'),
  (req, res) => {
    const items = ordersStore.listCart(req.auth!.userId);
    let subtotalMinor = 0;
    let currency: CurrencyCode = 'INR';
    const enriched = items.map((item) => {
      const listing = catalogStore.getById(item.phoneId)?.phone ?? null;
      if (listing && listing.status === 'available') {
        subtotalMinor += listing.price.amountMinor * item.quantity;
        currency = listing.price.currency;
      }
      return { ...item, phone: listing };
    });
    res.json({
      items: enriched,
      subtotal: { amountMinor: subtotalMinor, currency },
    });
  }
);

cartOrdersRouter.post(
  '/cart',
  requireAuth,
  requirePermission('cart:manage_own'),
  (req, res, next) => {
    const phoneId = typeof req.body?.phoneId === 'string' ? req.body.phoneId.trim() : '';
    const quantity = parseQuantity(req.body?.quantity ?? 1);
    if (!phoneId) {
      next(new AppError(400, 'INVALID_PHONE_ID', 'phoneId is required.'));
      return;
    }
    if (quantity === null) {
      next(
        new AppError(
          400,
          'INVALID_QUANTITY',
          `Quantity must be an integer between 1 and ${MAX_QTY_PER_LINE}.`
        )
      );
      return;
    }
    const listing = catalogStore.getById(phoneId);
    if (!listing || listing.phone.status !== 'available') {
      next(new AppError(404, 'PHONE_NOT_FOUND', 'Available phone listing not found.'));
      return;
    }
    if (listing.phone.stockQty < quantity) {
      next(new AppError(409, 'OUT_OF_STOCK', 'Requested quantity exceeds available stock.'));
      return;
    }
    const item = ordersStore.upsertCartItem(req.auth!.userId, phoneId, quantity);
    res.status(201).json({ item });
  }
);

cartOrdersRouter.delete(
  '/cart/:phoneId',
  requireAuth,
  requirePermission('cart:manage_own'),
  (req, res, next) => {
    const removed = ordersStore.removeCartItem(req.auth!.userId, req.params.phoneId);
    if (!removed) {
      next(new AppError(404, 'CART_ITEM_NOT_FOUND', 'Item was not in your cart.'));
      return;
    }
    res.json({ removed: true, phoneId: req.params.phoneId });
  }
);

// --- Reservation hold (F05 — gated by FEATURE_FLAGS while TBD-01 is undecided) ---
cartOrdersRouter.post(
  '/reservations',
  requireAuth,
  requirePermission('order:create_own'),
  (_req, _res, next) => {
    if (!FEATURE_FLAGS.reservationFlow.enabled) {
      next(
        new AppError(409, 'FEATURE_TBD', POLICIES_TBD.reservationAmountMinor.label, {
          referenceId: POLICIES_TBD.reservationAmountMinor.referenceId,
        })
      );
      return;
    }
    next(new AppError(501, 'NOT_IMPLEMENTED', 'Reservation flow is not yet finalized.'));
  }
);

// --- Orders ---
cartOrdersRouter.get('/orders', requireAuth, (req, res, next) => {
  const canReadAny = hasPermission(req.auth!.role, 'order:read_any');
  const scopeOwn = req.query.scope === 'own';

  if (canReadAny && !scopeOwn) {
    res.json({ items: ordersStore.listAllOrders() });
    return;
  }
  if (!hasPermission(req.auth!.role, 'order:read_own')) {
    next(new AppError(403, 'FORBIDDEN', 'You do not have permission to view orders.'));
    return;
  }
  res.json({ items: ordersStore.listOrdersByUser(req.auth!.userId) });
});

cartOrdersRouter.post(
  '/orders',
  requireAuth,
  requirePermission('order:create_own'),
  (req, res, next) => {
    const forbidden = findForbiddenPaymentFields(req.body);
    if (forbidden.length > 0) {
      next(
        new AppError(
          400,
          'FORBIDDEN_PAYMENT_FIELDS',
          'Mobix never accepts or stores raw card numbers, CVVs, expiry dates, or OTPs.',
          { rejectedFields: forbidden }
        )
      );
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    let postalCode = typeof body.postalCode === 'string' ? body.postalCode.trim() : '';

    if (body.address && typeof body.address === 'object') {
      const addr = body.address as Record<string, unknown>;
      const validation = validateCheckoutAddress({
        fullName: String(addr.fullName ?? ''),
        phone: String(addr.phone ?? ''),
        street: String(addr.street ?? ''),
        city: String(addr.city ?? ''),
        postalCode: String(addr.postalCode ?? ''),
      });
      if (!validation.valid) {
        next(
          new AppError(400, 'INVALID_ADDRESS', 'Please provide a valid delivery address.', {
            fields: validation.errors,
          })
        );
        return;
      }
      postalCode = String(addr.postalCode).trim();
    }

    if (!validateIndianPinCode(postalCode)) {
      next(
        new AppError(400, 'INVALID_POSTAL_CODE', 'Enter a valid 6-digit Indian PIN code.')
      );
      return;
    }

    // Build line requests from body.items OR caller's saved cart.
    let fromCart = false;
    const rawItems: Array<{ phoneId: string; quantity: number }> = [];

    if (Array.isArray(body.items)) {
      for (const rawEntry of body.items) {
        if (!rawEntry || typeof rawEntry !== 'object') {
          next(new AppError(400, 'INVALID_ORDER_ITEMS', 'Each order item must be an object.'));
          return;
        }
        const entry = rawEntry as Record<string, unknown>;
        const phoneId = typeof entry.phoneId === 'string' ? entry.phoneId.trim() : '';
        const qty = parseQuantity(entry.quantity ?? 1);
        if (!phoneId || qty === null) {
          next(
            new AppError(
              400,
              'INVALID_ORDER_ITEMS',
              `Each item requires a phoneId and integer quantity (1-${MAX_QTY_PER_LINE}).`
            )
          );
          return;
        }
        rawItems.push({ phoneId, quantity: qty });
      }
    } else {
      const cartItems = ordersStore.listCart(req.auth!.userId);
      if (cartItems.length === 0) {
        next(new AppError(400, 'EMPTY_CART', 'Provide items or add a phone to your cart first.'));
        return;
      }
      fromCart = true;
      for (const c of cartItems) {
        rawItems.push({ phoneId: c.phoneId, quantity: c.quantity });
      }
    }

    if (rawItems.length === 0) {
      next(new AppError(400, 'EMPTY_ORDER', 'At least one phone is required to create an order.'));
      return;
    }

    // Merge duplicate phoneIds so stock locking is atomic per SKU.
    const merged = new Map<string, number>();
    for (const item of rawItems) {
      const nextQty = (merged.get(item.phoneId) ?? 0) + item.quantity;
      if (nextQty > MAX_QTY_PER_LINE) {
        next(
          new AppError(
            400,
            'INVALID_QUANTITY',
            `Combined quantity for a listing cannot exceed ${MAX_QTY_PER_LINE}.`
          )
        );
        return;
      }
      merged.set(item.phoneId, nextQty);
    }

    // Validate existence, availability, and single currency before holding stock.
    // All prices are strictly read from catalogStore; any client-sent prices are ignored.
    const orderItems: OrderItem[] = [];
    let currency: CurrencyCode | null = null;
    let countryCode: CountryCode = 'IN';
    let subtotalMinor = 0;

    for (const [phoneId, quantity] of merged.entries()) {
      const listing = catalogStore.getById(phoneId);
      if (!listing) {
        next(new AppError(404, 'PHONE_NOT_FOUND', `Listing not found: ${phoneId}`));
        return;
      }
      if (listing.phone.status !== 'available' || listing.phone.stockQty < quantity) {
        next(
          new AppError(
            409,
            'OUT_OF_STOCK',
            `Listing is unavailable or out of stock: ${listing.phone.title}`
          )
        );
        return;
      }
      if (currency === null) {
        currency = listing.phone.price.currency;
        countryCode = listing.phone.countryCode;
      } else if (listing.phone.price.currency !== currency) {
        next(
          new AppError(
            400,
            'MIXED_CURRENCIES',
            'All items in a single order must share the same currency.'
          )
        );
        return;
      }
      orderItems.push({
        phoneId,
        titleSnapshot: listing.phone.title,
        unitPrice: { ...listing.phone.price },
        quantity,
      });
      subtotalMinor += listing.phone.price.amountMinor * quantity;
    }

    // Atomically hold stock; roll back all prior holds if any single line fails.
    const held: Array<{ phoneId: string; quantity: number }> = [];
    for (const item of orderItems) {
      if (!catalogStore.tryHoldQuantity(item.phoneId, item.quantity)) {
        for (const prior of held) {
          catalogStore.releaseHeldQuantity(prior.phoneId, prior.quantity);
        }
        next(
          new AppError(
            409,
            'OUT_OF_STOCK',
            `Could not reserve stock for ${item.titleSnapshot}.`
          )
        );
        return;
      }
      held.push({ phoneId: item.phoneId, quantity: item.quantity });
    }

    const orderCurrency: CurrencyCode = currency ?? 'INR';
    const record = ordersStore.createOrder(
      {
        userId: req.auth!.userId,
        reservationId: null,
        items: orderItems,
        postalCode,
        countryCode,
        subtotal: { amountMinor: subtotalMinor, currency: orderCurrency },
        shipping: null, // Fee remains TBD-05.
        discount: { amountMinor: 0, currency: orderCurrency },
        total: { amountMinor: subtotalMinor, currency: orderCurrency },
        status: 'pending_payment',
        timeline: [
          {
            status: 'pending_payment',
            note: 'Order created with server-verified pricing. Awaiting payment verification.',
            createdAt: new Date().toISOString(),
          },
        ],
        deliveredAt: null,
      },
      fromCart
    );

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'order_created',
      resourceType: 'order',
      resourceId: record.order.id,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.status(201).json({ order: record.order });
  }
);

cartOrdersRouter.get('/orders/:id', requireAuth, (req, res, next) => {
  const record = ordersStore.getOrderRecord(req.params.id);
  if (!record) {
    next(new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.'));
    return;
  }
  const isOwner = record.order.userId === req.auth!.userId;
  const canReadAny = hasPermission(req.auth!.role, 'order:read_any');
  if (!isOwner && !canReadAny) {
    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'ownership_denied:order:read_own',
      resourceType: 'order',
      resourceId: req.params.id,
      outcome: 'denied',
      requestId: req.requestId,
    });
    next(new AppError(403, 'FORBIDDEN', 'You do not have access to this order.'));
    return;
  }
  res.json({
    order: record.order,
    payments: ordersStore.findPaymentsByOrder(record.order.id),
  });
});
