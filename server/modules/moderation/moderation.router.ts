import { Router } from 'express';
import { requireAuth, requirePermission } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errors.ts';
import { auditStore } from '../audit/audit.store.ts';
import { catalogStore } from '../catalog/catalog.store.ts';

export const moderationRouter = Router();

moderationRouter.get(
  '/moderation/queue',
  requireAuth,
  requirePermission('catalog:moderate'),
  (_req, res) => {
    const items = catalogStore.listPendingModeration().map((entry) => ({
      phone: entry.phone,
      moderationNote: entry.moderationNote,
    }));
    res.json({ items });
  }
);

moderationRouter.post(
  '/moderation/:id/decision',
  requireAuth,
  requirePermission('catalog:moderate'),
  (req, res, next) => {
    const existing = catalogStore.getById(req.params.id);
    if (!existing) {
      next(new AppError(404, 'NOT_FOUND', 'Listing not found.'));
      return;
    }

    const body = (req.body ?? {}) as Record<string, unknown>;
    const decision = body.decision;
    const reason = typeof body.reason === 'string' ? body.reason.trim() : '';

    if (decision !== 'approve' && decision !== 'reject') {
      next(new AppError(400, 'VALIDATION_ERROR', 'Decision must be "approve" or "reject".'));
      return;
    }
    if (decision === 'reject' && reason.length < 3) {
      next(new AppError(400, 'VALIDATION_ERROR', 'A rejection reason is required.'));
      return;
    }

    const updated = catalogStore.moderate(
      existing.phone.id,
      decision === 'approve' ? 'available' : 'rejected',
      reason || null
    );

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: `moderation:${decision}`,
      resourceType: 'phone_listing',
      resourceId: existing.phone.id,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.json({ phone: updated!.phone, moderationNote: updated!.moderationNote });
  }
);
