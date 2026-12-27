import { Router } from 'express';
import { findForbiddenPaymentFields } from '../../../src/config/security.ts';
import type { PaymentMethod } from '../../../src/types/domain.ts';
import { loadServerConfig } from '../../config/env.ts';
import { requireAuth, requirePermission } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errors.ts';
import { createRateLimiter } from '../../middleware/rateLimit.ts';
import { auditStore } from '../audit/audit.store.ts';
import { ordersStore, verifyPaymentSignature } from '../cart-orders/orders.store.ts';
import { catalogStore } from '../catalog/catalog.store.ts';

export const paymentsRouter = Router();

const paymentsLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  keyPrefix: 'payments',
});

const ALLOWED_METHODS = new Set<PaymentMethod>(['upi', 'card', 'netbanking', 'test']);

paymentsRouter.use('/payments', (req, _res, next) => {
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
  next();
});

paymentsRouter.post(
  '/payments/create-intent',
  paymentsLimiter,
  requireAuth,
  requirePermission('order:create_own'),
  (req, res, next) => {
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    const methodRaw = typeof req.body?.method === 'string' ? req.body.method.trim().toLowerCase() : 'test';
    const method = (ALLOWED_METHODS.has(methodRaw as PaymentMethod)
      ? methodRaw
      : 'test') as PaymentMethod;

    if (!orderId) {
      next(new AppError(400, 'INVALID_ORDER_ID', 'orderId is required.'));
      return;
    }

    const record = ordersStore.getOrderRecord(orderId);
    if (!record) {
      next(new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.'));
      return;
    }
    if (record.order.userId !== req.auth!.userId) {
      auditStore.record({
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'ownership_denied:payment_create',
        resourceType: 'order',
        resourceId: orderId,
        outcome: 'denied',
        requestId: req.requestId,
      });
      next(new AppError(403, 'FORBIDDEN', 'You can only pay for your own orders.'));
      return;
    }
    if (record.order.status !== 'pending_payment') {
      next(
        new AppError(
          409,
          'ORDER_NOT_PAYABLE',
          `Order cannot accept payment in status "${record.order.status}".`
        )
      );
      return;
    }

    const config = loadServerConfig();
    const gateway = config.paymentMode === 'live' ? 'razorpay' : 'test_sandbox';

    // Always use authoritative server-side order total; ignore any client-sent amount.
    const payment = ordersStore.createPaymentIntent({
      orderId: record.order.id,
      method,
      amountMinor: record.order.total.amountMinor,
      currency: record.order.total.currency,
      gateway,
    });

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'payment_intent_created',
      resourceType: 'payment',
      resourceId: payment.id,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.status(201).json({
      payment,
      mode: gateway,
      notice:
        gateway === 'test_sandbox'
          ? 'Test-mode payment intent created. No real money is charged.'
          : 'Payment intent created.',
    });
  }
);

paymentsRouter.post(
  '/payments/verify',
  paymentsLimiter,
  requireAuth,
  requirePermission('order:create_own'),
  (req, res, next) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const paymentId = typeof body.paymentId === 'string' ? body.paymentId.trim() : '';
    const gatewayOrderRef =
      typeof body.gatewayOrderRef === 'string' ? body.gatewayOrderRef.trim() : '';
    const gatewayPaymentRef =
      typeof body.gatewayPaymentRef === 'string' ? body.gatewayPaymentRef.trim() : '';
    const signature = typeof body.signature === 'string' ? body.signature.trim() : '';
    const outcome =
      typeof body.outcome === 'string' ? body.outcome.trim().toLowerCase() : 'succeeded';

    if (!paymentId) {
      next(new AppError(400, 'INVALID_PAYMENT_ID', 'paymentId is required.'));
      return;
    }
    if (outcome !== 'succeeded' && outcome !== 'failed' && outcome !== 'pending') {
      next(new AppError(400, 'INVALID_PAYMENT_OUTCOME', 'Outcome must be succeeded, failed, or pending.'));
      return;
    }

    const payment = ordersStore.getPayment(paymentId);
    if (!payment || !payment.orderId) {
      next(new AppError(404, 'PAYMENT_NOT_FOUND', 'Payment record not found.'));
      return;
    }

    const record = ordersStore.getOrderRecord(payment.orderId);
    if (!record) {
      next(new AppError(404, 'ORDER_NOT_FOUND', 'Associated order not found.'));
      return;
    }

    if (record.order.userId !== req.auth!.userId) {
      auditStore.record({
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'ownership_denied:payment_verify',
        resourceType: 'payment',
        resourceId: payment.id,
        outcome: 'denied',
        requestId: req.requestId,
      });
      next(new AppError(403, 'FORBIDDEN', 'You can only verify payments for your own orders.'));
      return;
    }

    if (payment.status === 'succeeded') {
      next(new AppError(409, 'PAYMENT_ALREADY_VERIFIED', 'This payment has already been verified.'));
      return;
    }
    if (payment.status !== 'pending') {
      next(
        new AppError(
          409,
          'PAYMENT_NOT_PENDING',
          `Payment cannot be verified in status "${payment.status}".`
        )
      );
      return;
    }

    if (gatewayOrderRef && gatewayOrderRef !== payment.gatewayOrderRef) {
      next(new AppError(400, 'PAYMENT_REF_MISMATCH', 'Gateway order reference does not match.'));
      return;
    }

    // Pending holds stock and leaves order awaiting final confirmation (Workflow 3.8).
    if (outcome === 'pending') {
      const pendingPayment = ordersStore.updatePaymentStatus(
        payment.id,
        'pending',
        gatewayPaymentRef || null
      );
      res.json({
        payment: pendingPayment,
        order: record.order,
        note: 'Payment is still pending confirmation. Stock hold remains active.',
      });
      return;
    }

    // Failed outcome marks payment failed, cancels pending order, and releases stock once.
    if (outcome === 'failed') {
      const failedPayment = ordersStore.updatePaymentStatus(
        payment.id,
        'failed',
        gatewayPaymentRef || null
      );
      if (!record.stockReleased) {
        for (const item of record.order.items) {
          catalogStore.releaseHeldQuantity(item.phoneId, item.quantity);
        }
        ordersStore.markStockReleased(record.order.id);
      }
      const cancelledOrder = ordersStore.appendOrderStatus(
        record.order.id,
        'cancelled',
        'Payment failed; held stock has been released back to inventory.'
      );
      auditStore.record({
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'payment_failed',
        resourceType: 'payment',
        resourceId: payment.id,
        outcome: 'failure',
        requestId: req.requestId,
      });
      res.json({ payment: failedPayment, order: cancelledOrder });
      return;
    }

    // Success path strictly requires a valid HMAC-SHA256 gateway signature.
    if (!gatewayPaymentRef || !signature) {
      next(
        new AppError(
          400,
          'MISSING_PAYMENT_SIGNATURE',
          'gatewayPaymentRef and signature are required to confirm payment.'
        )
      );
      return;
    }

    if (!verifyPaymentSignature(payment.gatewayOrderRef, gatewayPaymentRef, signature)) {
      auditStore.record({
        actorId: req.auth!.userId,
        actorRole: req.auth!.role,
        action: 'payment_verification_failed',
        resourceType: 'payment',
        resourceId: payment.id,
        outcome: 'denied',
        requestId: req.requestId,
      });
      next(
        new AppError(
          400,
          'INVALID_PAYMENT_SIGNATURE',
          'Payment signature verification failed. Order was not confirmed.'
        )
      );
      return;
    }

    if (record.order.status !== 'pending_payment') {
      next(
        new AppError(
          409,
          'ORDER_NOT_PAYABLE',
          `Order cannot be confirmed from status "${record.order.status}".`
        )
      );
      return;
    }

    const verifiedPayment = ordersStore.updatePaymentStatus(
      payment.id,
      'succeeded',
      gatewayPaymentRef
    );
    for (const item of record.order.items) {
      catalogStore.finalizeHeldQuantity(item.phoneId);
    }
    if (record.fromCart) {
      ordersStore.clearCart(record.order.userId);
    }
    const confirmedOrder = ordersStore.appendOrderStatus(
      record.order.id,
      'confirmed',
      'Payment verified server-side. Order confirmed.'
    );

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'payment_verified',
      resourceType: 'payment',
      resourceId: payment.id,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.json({ payment: verifiedPayment, order: confirmedOrder });
  }
);
