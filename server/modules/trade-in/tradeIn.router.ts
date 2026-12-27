import { Router } from 'express';
import {
  validateExchangeRequest,
  validateSellRequest,
} from '../../../src/config/checkoutValidation.ts';
import { POLICIES_TBD } from '../../../src/config/policies.ts';
import type { BatterySource } from '../../../src/types/domain.ts';
import { hasPermission } from '../../../src/types/roles.ts';
import { requireAuth, requirePermission } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errors.ts';
import { auditStore } from '../audit/audit.store.ts';
import { catalogStore } from '../catalog/catalog.store.ts';
import { tradeInStore } from './tradeIn.store.ts';

export const tradeInRouter = Router();

const ALLOWED_BATTERY_SOURCES = new Set<BatterySource>([
  'manufacturer_diagnostic',
  'inspection_partner',
  'seller_declared',
  'unverified',
]);

function isSafePhotoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

// Public stateless estimate endpoint — formula explicitly stays TBD-03 (zero invented numbers).
tradeInRouter.post('/sell-requests/estimate', (req, res, next) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const brand = String(body.brand ?? '').trim();
  const model = String(body.model ?? '').trim();
  if (!brand || model.length < 2) {
    next(new AppError(400, 'VALIDATION_ERROR', 'brand and model are required for an estimate check.'));
    return;
  }
  res.json({
    brand,
    model,
    estimatedPrice: null,
    status: 'TBD',
    referenceId: POLICIES_TBD.sellPriceEstimateFormula.referenceId,
    note: POLICIES_TBD.sellPriceEstimateFormula.label,
  });
});

tradeInRouter.get('/sell-requests', requireAuth, (req, res, next) => {
  const canModerate = hasPermission(req.auth!.role, 'sell_request:moderate');
  const scopeOwn = req.query.scope === 'own';

  if (canModerate && !scopeOwn) {
    res.json({ items: tradeInStore.listAllSellRequests() });
    return;
  }
  if (!hasPermission(req.auth!.role, 'sell_request:read_own')) {
    next(new AppError(403, 'FORBIDDEN', 'You do not have permission to view sell requests.'));
    return;
  }
  res.json({ items: tradeInStore.listSellRequestsBySeller(req.auth!.userId) });
});

tradeInRouter.post(
  '/sell-requests',
  requireAuth,
  requirePermission('sell_request:create_own'),
  (req, res, next) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateSellRequest({
      brand: String(body.brand ?? ''),
      model: String(body.model ?? ''),
      ramGb: Number(body.ramGb),
      storageGb: Number(body.storageGb),
      expectedPriceInr: Number(body.expectedPriceInr),
    });

    if (!validation.valid) {
      next(
        new AppError(400, 'VALIDATION_ERROR', 'Invalid sell request details.', {
          fields: validation.errors,
        })
      );
      return;
    }

    const batteryRaw = (body.battery && typeof body.battery === 'object'
      ? body.battery
      : {}) as Record<string, unknown>;
    let healthPct: number | null = null;
    if (batteryRaw.healthPct !== null && batteryRaw.healthPct !== undefined && batteryRaw.healthPct !== '') {
      const parsedHealth = Number(batteryRaw.healthPct);
      if (!Number.isInteger(parsedHealth) || parsedHealth < 1 || parsedHealth > 100) {
        next(new AppError(400, 'VALIDATION_ERROR', 'Battery healthPct must be an integer between 1 and 100.'));
        return;
      }
      healthPct = parsedHealth;
    }

    const sourceRaw = String(batteryRaw.source ?? 'unverified');
    const source: BatterySource = ALLOWED_BATTERY_SOURCES.has(sourceRaw as BatterySource)
      ? (sourceRaw as BatterySource)
      : 'unverified';

    const photoUrls: string[] = [];
    if (Array.isArray(body.photoUrls)) {
      if (body.photoUrls.length > 6) {
        next(new AppError(400, 'VALIDATION_ERROR', 'Maximum 6 photo URLs are allowed.'));
        return;
      }
      for (const entry of body.photoUrls) {
        if (typeof entry !== 'string' || !isSafePhotoUrl(entry)) {
          next(new AppError(400, 'INVALID_PHOTO_URL', 'Photo URLs must use https or relative paths.'));
          return;
        }
        photoUrls.push(entry.trim());
      }
    }

    const expectedPriceMinor = Math.round(Number(body.expectedPriceInr) * 100);
    const sellRequest = tradeInStore.createSellRequest({
      sellerId: req.auth!.userId,
      brand: String(body.brand).trim(),
      model: String(body.model).trim(),
      ramGb: Number(body.ramGb),
      storageGb: Number(body.storageGb),
      conditionNotes: String(body.conditionNotes ?? '').trim().slice(0, 1000),
      battery: {
        healthPct,
        source,
        verifiedAt: null,
      },
      expectedPrice: { amountMinor: expectedPriceMinor, currency: 'INR' },
      photoUrls,
    });

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'sell_request_created',
      resourceType: 'sell_request',
      resourceId: sellRequest.id,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.status(201).json({
      sellRequest,
      policyNote: POLICIES_TBD.sellVerificationRules.label,
    });
  }
);

tradeInRouter.post(
  '/sell-requests/:id/decision',
  requireAuth,
  requirePermission('sell_request:moderate'),
  (req, res, next) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const decision = body.decision;
    if (
      decision !== 'approved' &&
      decision !== 'rejected' &&
      decision !== 'inspection_required'
    ) {
      next(
        new AppError(
          400,
          'VALIDATION_ERROR',
          'Decision must be approved, rejected, or inspection_required.'
        )
      );
      return;
    }
    const note = typeof body.note === 'string' ? body.note.trim() : '';
    if (decision === 'rejected' && note.length < 3) {
      next(
        new AppError(400, 'VALIDATION_ERROR', 'A rejection reason (at least 3 characters) is required.')
      );
      return;
    }

    const updated = tradeInStore.decideSellRequest(req.params.id, decision, note || null);
    if (!updated) {
      next(new AppError(404, 'NOT_FOUND', 'Sell request not found.'));
      return;
    }

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: `sell_request_${decision}`,
      resourceType: 'sell_request',
      resourceId: updated.id,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.json({ sellRequest: updated });
  }
);

// --- Exchanges ---
tradeInRouter.get('/exchanges', requireAuth, (req, res, next) => {
  if (hasPermission(req.auth!.role, 'exchange:manage_any')) {
    res.json({ items: tradeInStore.listAllExchanges() });
    return;
  }
  if (hasPermission(req.auth!.role, 'exchange:inspect_assigned')) {
    res.json({ items: tradeInStore.listExchangesForInspector(req.auth!.userId) });
    return;
  }
  if (hasPermission(req.auth!.role, 'exchange:read_own')) {
    res.json({ items: tradeInStore.listExchangesByUser(req.auth!.userId) });
    return;
  }
  next(new AppError(403, 'FORBIDDEN', 'You do not have permission to view exchanges.'));
});

tradeInRouter.post(
  '/exchanges',
  requireAuth,
  requirePermission('exchange:create_own'),
  (req, res, next) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateExchangeRequest({
      oldBrand: String(body.oldBrand ?? ''),
      oldModel: String(body.oldModel ?? ''),
      storageGb: Number(body.storageGb),
      turnsOn: body.turnsOn !== false,
    });
    if (!validation.valid) {
      next(
        new AppError(400, 'VALIDATION_ERROR', 'Invalid exchange request details.', {
          fields: validation.errors,
        })
      );
      return;
    }

    let targetPhoneId: string | null = null;
    if (typeof body.targetPhoneId === 'string' && body.targetPhoneId.trim()) {
      const candidate = body.targetPhoneId.trim();
      const target = catalogStore.getById(candidate);
      if (!target) {
        next(new AppError(404, 'PHONE_NOT_FOUND', 'Target phone for exchange was not found.'));
        return;
      }
      targetPhoneId = candidate;
    }

    const oldDeviceSummary = `${String(body.oldBrand).trim()} ${String(body.oldModel).trim()} (${Number(body.storageGb)}GB, powers on: ${body.turnsOn !== false ? 'yes' : 'no'})`;
    const record = tradeInStore.createExchange({
      userId: req.auth!.userId,
      targetPhoneId,
      oldDeviceSummary,
    });

    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'exchange_created',
      resourceType: 'exchange',
      resourceId: record.exchange.id,
      outcome: 'success',
      requestId: req.requestId,
    });

    res.status(201).json({
      exchange: record.exchange,
      policyNote: POLICIES_TBD.exchangeInspectionPolicy.label,
    });
  }
);

tradeInRouter.post('/exchanges/:id/inspect', requireAuth, (req, res, next) => {
  const canInspectAssigned = hasPermission(req.auth!.role, 'exchange:inspect_assigned');
  const canManageAny = hasPermission(req.auth!.role, 'exchange:manage_any');
  if (!canInspectAssigned && !canManageAny) {
    auditStore.record({
      actorId: req.auth!.userId,
      actorRole: req.auth!.role,
      action: 'permission_denied:exchange:inspect_assigned',
      resourceType: 'exchange',
      resourceId: req.params.id,
      outcome: 'denied',
      requestId: req.requestId,
    });
    next(
      new AppError(
        403,
        'FORBIDDEN',
        'Only assigned inspection partners or admins can submit exchange inspections.'
      )
    );
    return;
  }

  const existing = tradeInStore.getExchangeRecord(req.params.id);
  if (!existing) {
    next(new AppError(404, 'NOT_FOUND', 'Exchange request not found.'));
    return;
  }

  // Prevent an inspection partner from overwriting another partner's assigned inspection.
  if (
    !canManageAny &&
    existing.exchange.inspectionPartnerId &&
    existing.exchange.inspectionPartnerId !== req.auth!.userId
  ) {
    next(new AppError(403, 'FORBIDDEN', 'This exchange is assigned to a different inspector.'));
    return;
  }

  if (existing.exchange.status === 'cancelled' || existing.exchange.status === 'completed') {
    next(
      new AppError(
        409,
        'INVALID_STATE',
        `Cannot inspect exchange in status "${existing.exchange.status}".`
      )
    );
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  let finalOfferMinor: number;
  if (typeof body.finalOfferMinor === 'number' && Number.isInteger(body.finalOfferMinor)) {
    finalOfferMinor = body.finalOfferMinor;
  } else if (body.finalOfferInr !== undefined && Number.isFinite(Number(body.finalOfferInr))) {
    finalOfferMinor = Math.round(Number(body.finalOfferInr) * 100);
  } else {
    next(
      new AppError(400, 'VALIDATION_ERROR', 'Provide a valid finalOfferInr or finalOfferMinor amount.')
    );
    return;
  }

  if (finalOfferMinor < 0) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Final offer amount cannot be negative.'));
    return;
  }

  const note = typeof body.notes === 'string' ? body.notes.trim().slice(0, 1000) : null;
  const updated = tradeInStore.recordInspection(
    req.params.id,
    req.auth!.userId,
    { amountMinor: finalOfferMinor, currency: 'INR' },
    note,
    'final_offer_sent'
  );

  auditStore.record({
    actorId: req.auth!.userId,
    actorRole: req.auth!.role,
    action: 'exchange_inspected',
    resourceType: 'exchange',
    resourceId: req.params.id,
    outcome: 'success',
    requestId: req.requestId,
  });

  res.json({
    exchange: updated!.exchange,
    inspectionNote: updated!.inspectionNote,
  });
});
