import { Router } from 'express';
import { POLICIES_TBD } from '../../../src/config/policies.ts';
import type { OrderStatus } from '../../../src/types/domain.ts';
import { UserRole } from '../../../src/types/roles.ts';
import { requireAuth, requirePermission } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errors.ts';
import { auditStore } from '../audit/audit.store.ts';
import { authStore, toPublicProfile } from '../auth/auth.store.ts';
import { ordersStore } from '../cart-orders/orders.store.ts';

export const adminRouter = Router();

adminRouter.get('/maintenance/status', (_req, res) => {
  const state = authStore.getMaintenance();
  res.json({ isActive: state.isActive, updatedAt: state.updatedAt });
});

adminRouter.post(
  '/admin/maintenance',
  requireAuth,
  requirePermission('maintenance:grant'),
  (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const isActive = body.isActive === true;
    const developerId = typeof body.developerId === 'string' ? body.developerId : null;

    const updated = authStore.setMaintenance({
      isActive,
      updatedBy: req.auth!.userId,
      developerId,
    });

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: isActive ? 'maintenance:enable' : 'maintenance:disable',
      resourceType: 'maintenance_access',
      resourceId: developerId,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.json({
      maintenance: updated,
      policyNote: 'Whether maintenance mode blocks active orders/payments remains [TBD].',
    });
  }
);

adminRouter.get(
  '/admin/audit-logs',
  requireAuth,
  requirePermission('audit:read'),
  (req, res) => {
    const limit = Number(req.query.limit ?? 50);
    res.json({ items: auditStore.list(Number.isFinite(limit) ? limit : 50) });
  }
);

adminRouter.get(
  '/admin/verifications',
  requireAuth,
  requirePermission('catalog:moderate'),
  (_req, res) => {
    res.json({ items: authStore.listVerifications() });
  }
);

adminRouter.post(
  '/admin/verifications/:id/decision',
  requireAuth,
  requirePermission('catalog:moderate'),
  (req, res, next) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const decision = body.decision;
    if (decision !== 'verified' && decision !== 'rejected' && decision !== 'needs_info') {
      next(new AppError(400, 'VALIDATION_ERROR', 'Decision must be verified, rejected, or needs_info.'));
      return;
    }

    const updated = authStore.decideVerification(
      req.params.id,
      decision,
      typeof body.rejectionReason === 'string' ? body.rejectionReason : null
    );
    if (!updated) {
      next(new AppError(404, 'NOT_FOUND', 'Verification record not found.'));
      return;
    }

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: `seller:verification_${decision}`,
      resourceType: 'seller_verification',
      resourceId: updated.id,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.json({ verification: updated });
  }
);

adminRouter.post(
  '/admin/users/:id/role',
  requireAuth,
  requirePermission('roles:manage'),
  (req, res, next) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const nextRole = body.role;
    if (!Object.values(UserRole).includes(nextRole as UserRole)) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid role specified.'));
      return;
    }

    const updated = authStore.updateRole(req.params.id, nextRole as UserRole);
    if (!updated) {
      next(new AppError(404, 'NOT_FOUND', 'User not found.'));
      return;
    }

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: `user:role_set_${nextRole}`,
      resourceType: 'user',
      resourceId: updated.id,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.json({ user: toPublicProfile(updated) });
  }
);

const SALES_COUNTED_STATUSES = new Set<OrderStatus>([
  'confirmed',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
]);

adminRouter.get(
  '/admin/reports/sales',
  requireAuth,
  requirePermission('report:read_sales'),
  (req, res) => {
    const periodRaw = String(req.query.period ?? 'all').toLowerCase();
    const period: 'weekly' | 'monthly' | 'all' =
      periodRaw === 'weekly' || periodRaw === 'monthly' ? periodRaw : 'all';

    const nowMs = Date.now();
    const cutoffMs =
      period === 'weekly'
        ? nowMs - 7 * 24 * 60 * 60 * 1000
        : period === 'monthly'
          ? nowMs - 30 * 24 * 60 * 60 * 1000
          : 0;

    const filteredOrders = ordersStore
      .listAllOrders()
      .filter((order) => new Date(order.createdAt).getTime() >= cutoffMs);

    let confirmedOrderCount = 0;
    let pendingPaymentCount = 0;
    let cancelledOrderCount = 0;
    let returnOrderCount = 0;
    const grossByCurrency: Record<string, number> = {};

    for (const order of filteredOrders) {
      if (SALES_COUNTED_STATUSES.has(order.status)) {
        confirmedOrderCount += 1;
        grossByCurrency[order.total.currency] =
          (grossByCurrency[order.total.currency] ?? 0) + order.total.amountMinor;
      } else if (order.status === 'pending_payment') {
        pendingPaymentCount += 1;
      } else if (order.status === 'cancelled') {
        cancelledOrderCount += 1;
      } else if (order.status === 'return_requested' || order.status === 'returned') {
        returnOrderCount += 1;
      }
    }

    res.json({
      period,
      totalOrders: filteredOrders.length,
      confirmedOrderCount,
      pendingPaymentCount,
      cancelledOrderCount,
      returnOrderCount,
      grossSalesByCurrency: grossByCurrency,
      grossSalesMinorInr: grossByCurrency.INR ?? 0,
      commissionMinor: null,
      marketplaceFeesStatus: 'TBD',
      policyNote: POLICIES_TBD.marketplaceFees.label,
      isEmpty: confirmedOrderCount === 0,
      generatedAt: new Date().toISOString(),
    });
  }
);
