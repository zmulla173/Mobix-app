import { Router } from 'express';
import { POLICIES_TBD } from '../../../src/config/policies.ts';
import { findForbiddenPaymentFields } from '../../../src/config/security.ts';
import type { OrderStatus } from '../../../src/types/domain.ts';
import { hasPermission } from '../../../src/types/roles.ts';
import { authStore } from '../auth/auth.store.ts';
import { requireAuth, requirePermission } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errors.ts';
import { auditStore } from '../audit/audit.store.ts';
import { ordersStore } from '../cart-orders/orders.store.ts';
import { postSaleStore } from './postSale.store.ts';

export const postSaleRouter = Router();

const RETURN_ELIGIBLE_STATUSES = new Set<OrderStatus>([
  'confirmed',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
]);

const VERIFIED_PURCHASE_STATUSES = new Set<OrderStatus>([
  'confirmed',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'return_requested',
  'returned',
]);

// --- Returns (24-hr policy remains TBD-06) ---
postSaleRouter.get('/returns', requireAuth, (req, res, next) => {
  if (hasPermission(req.auth!.role, 'return:review_any')) {
    res.json({ items: postSaleStore.listAllReturns() });
    return;
  }
  if (hasPermission(req.auth!.role, 'return:create_own')) {
    res.json({ items: postSaleStore.listReturnsByUser(req.auth!.userId) });
    return;
  }
  next(new AppError(403, 'FORBIDDEN', 'You do not have permission to view returns.'));
});

postSaleRouter.post(
  '/returns',
  requireAuth,
  requirePermission('return:create_own'),
  (req, res, next) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

    if (!orderId || reason.length < 5) {
      next(
        new AppError(400, 'VALIDATION_ERROR', 'orderId and a reason (at least 5 characters) are required.')
      );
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
        action: 'ownership_denied:return_create',
        resourceType: 'order',
        resourceId: orderId,
        outcome: 'denied',
        requestId: req.requestId,
      });
      next(new AppError(403, 'FORBIDDEN', 'You can only request returns for your own orders.'));
      return;
    }
    if (!RETURN_ELIGIBLE_STATUSES.has(record.order.status)) {
      next(
        new AppError(
          409,
          'ORDER_NOT_RETURNABLE',
          `Return cannot be requested for order in status "${record.order.status}".`
        )
      );
      return;
    }
    if (postSaleStore.findActiveReturnByOrder(orderId)) {
      next(new AppError(409, 'RETURN_ALREADY_EXISTS', 'A return request already exists for this order.'));
      return;
    }

    const returnRequest = postSaleStore.createReturn({
      orderId,
      userId: req.auth!.userId,
      reason: reason.slice(0, 1000),
    });
    ordersStore.appendOrderStatus(
      orderId,
      'return_requested',
      'Return request submitted (eligibility & window rules [TBD-06]).'
    );

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'return_requested',
      resourceType: 'return_request',
      resourceId: returnRequest.id,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.status(201).json({
      returnRequest,
      policyNote: POLICIES_TBD.returnWindowHours.label,
    });
  }
);

// --- Verified-purchase reviews ---
postSaleRouter.get('/reviews', (req, res) => {
  const phoneId = typeof req.query.phoneId === 'string' ? req.query.phoneId.trim() : undefined;
  res.json({ items: postSaleStore.listPublishedReviews(phoneId || undefined) });
});

postSaleRouter.post(
  '/reviews',
  requireAuth,
  requirePermission('review:create_own'),
  (req, res, next) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const orderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';
    const phoneId = typeof body.phoneId === 'string' ? body.phoneId.trim() : '';
    const rating = Number(body.rating);
    const comment = typeof body.comment === 'string' ? body.comment.trim() : '';

    if (!orderId || !phoneId) {
      next(new AppError(400, 'VALIDATION_ERROR', 'orderId and phoneId are required.'));
      return;
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      next(new AppError(400, 'VALIDATION_ERROR', 'rating must be an integer between 1 and 5.'));
      return;
    }
    if (comment.length < 5 || comment.length > 1000) {
      next(new AppError(400, 'VALIDATION_ERROR', 'comment must be between 5 and 1000 characters.'));
      return;
    }

    const record = ordersStore.getOrderRecord(orderId);
    if (!record) {
      next(new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.'));
      return;
    }
    if (record.order.userId !== req.auth!.userId) {
      next(new AppError(403, 'FORBIDDEN', 'You can only review items from your own orders.'));
      return;
    }
    if (!VERIFIED_PURCHASE_STATUSES.has(record.order.status)) {
      next(
        new AppError(
          403,
          'UNVERIFIED_PURCHASE',
          'Only confirmed or delivered orders are eligible for verified reviews.'
        )
      );
      return;
    }
    if (!record.order.items.some((item) => item.phoneId === phoneId)) {
      next(
        new AppError(
          403,
          'UNVERIFIED_PURCHASE',
          'This phone was not part of the specified order.'
        )
      );
      return;
    }
    if (postSaleStore.hasReviewForOrderPhone(req.auth!.userId, orderId, phoneId)) {
      next(
        new AppError(409, 'DUPLICATE_REVIEW', 'You have already reviewed this phone for this order.')
      );
      return;
    }

    const user = authStore.findById(req.auth!.userId);
    const firstName = user?.fullName.split(/\s+/)[0] || 'Buyer';
    const review = postSaleStore.createReview({
      phoneId,
      orderId,
      userId: req.auth!.userId,
      authorLabel: `${firstName} (Verified Buyer)`,
      rating: rating as 1 | 2 | 3 | 4 | 5,
      comment,
    });

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'review_created',
      resourceType: 'review',
      resourceId: review.id,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.status(201).json({ review });
  }
);

// --- Support tickets ---
postSaleRouter.get('/support/tickets', requireAuth, (req, res, next) => {
  const canRespondAny = hasPermission(req.auth!.role, 'support:respond_any');
  const scopeOwn = req.query.scope === 'own';

  if (canRespondAny && !scopeOwn) {
    res.json({ items: postSaleStore.listAllTickets() });
    return;
  }
  if (!hasPermission(req.auth!.role, 'support:create_own')) {
    next(new AppError(403, 'FORBIDDEN', 'You do not have permission to view support tickets.'));
    return;
  }
  res.json({ items: postSaleStore.listTicketsByUser(req.auth!.userId) });
});

postSaleRouter.post(
  '/support/tickets',
  requireAuth,
  requirePermission('support:create_own'),
  (req, res, next) => {
    const forbidden = findForbiddenPaymentFields(req.body);
    if (forbidden.length > 0) {
      next(
        new AppError(
          400,
          'FORBIDDEN_SENSITIVE_FIELDS',
          'Never include passwords, OTPs, card numbers, CVVs, or PINs in support tickets.',
          { rejectedFields: forbidden }
        )
      );
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 2000) : undefined;
    const rawOrderId = typeof body.orderId === 'string' ? body.orderId.trim() : '';

    if (subject.length < 4 || subject.length > 200) {
      next(new AppError(400, 'VALIDATION_ERROR', 'subject must be between 4 and 200 characters.'));
      return;
    }

    let orderId: string | null = null;
    if (rawOrderId) {
      const orderRecord = ordersStore.getOrderRecord(rawOrderId);
      if (!orderRecord) {
        next(new AppError(404, 'ORDER_NOT_FOUND', 'Referenced order not found.'));
        return;
      }
      if (
        orderRecord.order.userId !== req.auth!.userId &&
        !hasPermission(req.auth!.role, 'order:read_any')
      ) {
        next(new AppError(403, 'FORBIDDEN', 'You cannot attach another user\'s order to a ticket.'));
        return;
      }
      orderId = rawOrderId;
    }

    const ticket = postSaleStore.createTicket({
      userId: req.auth!.userId,
      senderRole: req.auth!.role,
      orderId,
      subject,
      message,
    });

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'support_ticket_created',
      resourceType: 'support_ticket',
      resourceId: ticket.id,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.status(201).json({
      ticket,
      policyNote: POLICIES_TBD.supportHoursAndChannels.label,
    });
  }
);

postSaleRouter.get('/support/tickets/:id', requireAuth, (req, res, next) => {
  const ticket = postSaleStore.getTicket(req.params.id);
  if (!ticket) {
    next(new AppError(404, 'TICKET_NOT_FOUND', 'Support ticket not found.'));
    return;
  }
  const isOwner = ticket.userId === req.auth!.userId;
  const canRespondAny = hasPermission(req.auth!.role, 'support:respond_any');
  if (!isOwner && !canRespondAny) {
    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'ownership_denied:support_ticket',
      resourceType: 'support_ticket',
      resourceId: req.params.id,
      outcome: 'denied',
      requestId: req.requestId,
    });
    next(new AppError(403, 'FORBIDDEN', 'You do not have access to this support ticket.'));
    return;
  }
  res.json({ ticket });
});
