import { Router } from 'express';
import {
  buildSearchSuggestions,
  filterAndSortPhones,
} from '../../../src/services/mockPhoneRepository.ts';
import type {
  BatterySource,
  ConditionGrade,
  ListingType,
  PaginatedResult,
  PhoneListing,
} from '../../../src/types/domain.ts';
import { hasPermission } from '../../../src/types/roles.ts';
import { optionalAuth, requireAuth } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errors.ts';
import { auditStore } from '../audit/audit.store.ts';
import { catalogStore } from './catalog.store.ts';

export const catalogRouter = Router();

const VALID_LISTING_TYPES: readonly ListingType[] = ['new', 'used', 'refurbished'];
const VALID_CONDITIONS: readonly ConditionGrade[] = ['mint', 'excellent', 'good', 'fair', 'ungraded'];
const VALID_BATTERY_SOURCES: readonly BatterySource[] = [
  'manufacturer_diagnostic',
  'inspection_partner',
  'seller_declared',
  'unverified',
];

function parseOptionalInt(value: unknown): number | undefined {
  if (typeof value !== 'string' || value.trim() === '') return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

catalogRouter.get('/phones', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : undefined;
  const brand = typeof req.query.brand === 'string' ? req.query.brand : undefined;
  const listingTypeRaw = typeof req.query.listingType === 'string' ? req.query.listingType : undefined;
  const conditionRaw = typeof req.query.condition === 'string' ? req.query.condition : undefined;
  const sortRaw = typeof req.query.sort === 'string' ? req.query.sort : 'newest';

  const listingType = VALID_LISTING_TYPES.includes(listingTypeRaw as ListingType)
    ? (listingTypeRaw as ListingType)
    : undefined;
  const condition = VALID_CONDITIONS.includes(conditionRaw as ConditionGrade)
    ? (conditionRaw as ConditionGrade)
    : undefined;
  const sort =
    sortRaw === 'price_asc' || sortRaw === 'price_desc' ? sortRaw : 'newest';

  const page = Math.max(1, parseOptionalInt(req.query.page) ?? 1);
  const pageSize = Math.min(50, Math.max(1, parseOptionalInt(req.query.pageSize) ?? 12));

  const filtered = filterAndSortPhones(catalogStore.listAvailable(), {
    q,
    brand,
    listingType,
    condition,
    ramGb: parseOptionalInt(req.query.ramGb),
    storageGb: parseOptionalInt(req.query.storageGb),
    minPriceMinor: parseOptionalInt(req.query.minPrice),
    maxPriceMinor: parseOptionalInt(req.query.maxPrice),
    sort,
  });

  const start = (page - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);
  const response: PaginatedResult<PhoneListing> = {
    items,
    total: filtered.length,
    page,
    pageSize,
    isMockData: items.some((item) => item.isMockData),
  };

  res.json(response);
});

catalogRouter.get('/phones/suggestions', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const suggestions = buildSearchSuggestions(catalogStore.listAvailable(), q, 6);
  res.json({ suggestions });
});

catalogRouter.get('/banners', (_req, res) => {
  res.json({ items: catalogStore.listBanners() });
});

catalogRouter.get('/phones/:id', optionalAuth, (req, res, next) => {
  const entry = catalogStore.getById(req.params.id) ?? catalogStore.getBySlug(req.params.id);
  if (!entry) {
    next(new AppError(404, 'NOT_FOUND', 'Phone listing not found.'));
    return;
  }

  const isPublic = entry.phone.status === 'available';
  const isOwner = req.auth && entry.phone.seller.id === req.auth.userId;
  const isPrivileged =
    req.auth &&
    (hasPermission(req.auth.role, 'catalog:moderate') ||
      hasPermission(req.auth.role, 'catalog:write_any'));

  if (!isPublic && !isOwner && !isPrivileged) {
    next(new AppError(404, 'NOT_FOUND', 'Phone listing not found.'));
    return;
  }

  res.json({ phone: entry.phone, moderationNote: isPublic ? undefined : entry.moderationNote });
});

catalogRouter.post('/phones', requireAuth, (req, res, next) => {
  const auth = req.auth!;
  const canWriteAny = hasPermission(auth.role, 'catalog:write_any');
  const canWriteOwn = hasPermission(auth.role, 'catalog:write_own');
  if (!canWriteAny && !canWriteOwn) {
    next(new AppError(403, 'FORBIDDEN', 'Only verified sellers or admins can create listings.'));
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const brand = typeof body.brand === 'string' ? body.brand.trim() : '';
  const model = typeof body.model === 'string' ? body.model.trim() : '';
  const color = typeof body.color === 'string' ? body.color.trim() : 'Standard';
  const ramGb = Number(body.ramGb);
  const storageGb = Number(body.storageGb);
  const priceMinor = Number(body.priceMinor);
  const stockQty = body.stockQty !== undefined ? Number(body.stockQty) : 1;
  const listingType = VALID_LISTING_TYPES.includes(body.listingType as ListingType)
    ? (body.listingType as ListingType)
    : 'used';
  const conditionGrade = VALID_CONDITIONS.includes(body.conditionGrade as ConditionGrade)
    ? (body.conditionGrade as ConditionGrade)
    : 'ungraded';

  if (
    !brand ||
    !model ||
    !Number.isInteger(ramGb) ||
    ramGb <= 0 ||
    !Number.isInteger(storageGb) ||
    storageGb <= 0 ||
    !Number.isInteger(priceMinor) ||
    priceMinor <= 0 ||
    !Number.isInteger(stockQty) ||
    stockQty <= 0
  ) {
    next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'Provide valid brand, model, integer ramGb, storageGb, stockQty, and priceMinor (> 0).'
      )
    );
    return;
  }

  const rawBattery = (body.battery ?? {}) as Record<string, unknown>;
  const healthPct =
    typeof rawBattery.healthPct === 'number' &&
    rawBattery.healthPct >= 0 &&
    rawBattery.healthPct <= 100
      ? Math.round(rawBattery.healthPct)
      : null;
  const batterySource = VALID_BATTERY_SOURCES.includes(rawBattery.source as BatterySource)
    ? (rawBattery.source as BatterySource)
    : 'unverified';

  // CRITICAL: Sellers CANNOT bypass moderation — always start as pending_review.
  const initialStatus = canWriteAny && body.publishImmediately === true ? 'available' : 'pending_review';

  const record = catalogStore.create({
    brand,
    model,
    title: `${brand} ${model} (${ramGb}GB / ${storageGb}GB)`,
    listingType,
    conditionGrade,
    ramGb,
    storageGb,
    color,
    specs: {},
    battery: {
      healthPct,
      source: batterySource,
      verifiedAt: null,
    },
    warranty: {
      durationMonths: null,
      provider: 'tbd',
      summary: 'Warranty terms [TBD]',
    },
    price: { amountMinor: priceMinor, currency: 'INR' },
    countryCode: 'IN',
    stockQty,
    status: initialStatus,
    seller: {
      id: auth.userId,
      displayName: auth.email.split('@')[0],
      sellerType: canWriteAny ? 'mobix_direct' : auth.role === 'business_seller' ? 'business' : 'individual',
      isVerified: canWriteAny || auth.role === 'business_seller',
    },
    media: [],
    isMockData: false,
  });

  auditStore.record({
    actorId: auth.userId,
    actorRole: auth.role,
    action: `catalog:create_${initialStatus}`,
    resourceType: 'phone_listing',
    resourceId: record.phone.id,
    outcome: 'success',
    requestId: req.requestId,
  });

  res.status(201).json({ phone: record.phone });
});

catalogRouter.patch('/phones/:id', requireAuth, (req, res, next) => {
  const auth = req.auth!;
  const existing = catalogStore.getById(req.params.id);
  if (!existing) {
    next(new AppError(404, 'NOT_FOUND', 'Phone listing not found.'));
    return;
  }

  const canWriteAny = hasPermission(auth.role, 'catalog:write_any');
  const isOwner = existing.phone.seller.id === auth.userId;
  if (!canWriteAny && !isOwner) {
    next(new AppError(403, 'FORBIDDEN', 'You can only update your own listings.'));
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const patch: Parameters<typeof catalogStore.update>[1] = {};

  if (typeof body.color === 'string' && body.color.trim()) {
    patch.color = body.color.trim();
  }
  if (Number.isInteger(body.priceMinor) && Number(body.priceMinor) > 0) {
    patch.price = { amountMinor: Number(body.priceMinor), currency: existing.phone.price.currency };
  }
  if (Number.isInteger(body.stockQty) && Number(body.stockQty) >= 0) {
    patch.stockQty = Number(body.stockQty);
  }
  if (VALID_CONDITIONS.includes(body.conditionGrade as ConditionGrade)) {
    patch.conditionGrade = body.conditionGrade as ConditionGrade;
  }
  // Only admins may set status directly — sellers cannot self-approve to 'available'.
  if (body.status !== undefined) {
    if (!canWriteAny) {
      next(new AppError(403, 'FORBIDDEN', 'Sellers cannot change moderation status directly.'));
      return;
    }
    if (
      body.status === 'available' ||
      body.status === 'pending_review' ||
      body.status === 'archived'
    ) {
      patch.status = body.status;
    }
  }

  const updated = catalogStore.update(existing.phone.id, patch);
  auditStore.record({
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'catalog:update',
    resourceType: 'phone_listing',
    resourceId: existing.phone.id,
    outcome: 'success',
    requestId: req.requestId,
  });

  res.json({ phone: updated!.phone });
});

catalogRouter.delete('/phones/:id', requireAuth, (req, res, next) => {
  const auth = req.auth!;
  const existing = catalogStore.getById(req.params.id);
  if (!existing) {
    next(new AppError(404, 'NOT_FOUND', 'Phone listing not found.'));
    return;
  }

  const canWriteAny = hasPermission(auth.role, 'catalog:write_any');
  const isOwner = existing.phone.seller.id === auth.userId;
  if (!canWriteAny && !isOwner) {
    next(new AppError(403, 'FORBIDDEN', 'You can only archive your own listings.'));
    return;
  }

  const archived = catalogStore.archive(existing.phone.id);
  auditStore.record({
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'catalog:archive',
    resourceType: 'phone_listing',
    resourceId: existing.phone.id,
    outcome: 'success',
    requestId: req.requestId,
  });

  res.json({ phone: archived!.phone });
});
