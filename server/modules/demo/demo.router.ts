import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { Router, type NextFunction, type Request, type Response } from 'express';
import { AppError } from '../../middleware/errors.ts';
import { createRateLimiter } from '../../middleware/rateLimit.ts';
import {
  constantTimeTokenMatches,
  DEMO_UPLOAD_FILE_REGEX,
  demoStore,
  getUploadsDir,
  toPublicSeller,
  type DemoMarketplaceListing,
} from './demo.store.ts';
import { requireDemoAdmin } from './firebaseAdminVerify.ts';

export const demoRouter = Router();

const demoUploadLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 20,
  keyPrefix: 'demo-upload',
});
const demoWriteLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: 'demo-write',
});

const ALLOWED_LISTING_TYPES = new Set(['new', 'used', 'refurbished']);
const ALLOWED_CONDITIONS = new Set(['mint', 'excellent', 'good', 'fair', 'ungraded']);
const ALLOWED_BATTERY_SOURCES = new Set([
  'manufacturer_diagnostic',
  'inspection_partner',
  'seller_declared',
  'unverified',
]);
const ALLOWED_DELIVERY_MODES = new Set(['pickup', 'delivery', 'both']);
const ID_REGEX = /^[a-zA-Z0-9_-]{2,128}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function isSafeImageUrl(url: string): boolean {
  if (!url || url.length > 512 || /[\s\u0000-\u001f\u007f]/.test(url)) return false;
  if (url.startsWith('/api/v1/demo/uploads/')) {
    const fileName = url.slice('/api/v1/demo/uploads/'.length);
    return DEMO_UPLOAD_FILE_REGEX.test(fileName);
  }
  if (url.startsWith('/src/assets/')) {
    return !url.includes('..');
  }
  if (url.startsWith('https://')) {
    try {
      const parsed = new URL(url);
      return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
    } catch {
      return false;
    }
  }
  return false;
}

function requireDemoModeEnabled(_req: Request, _res: Response, next: NextFunction): void {
  if (!demoStore.isDemoModeEnabled()) {
    next(
      new AppError(
        403,
        'DEMO_MODE_DISABLED',
        'Demo seller mode is currently disabled. Please sign in to use standard seller accounts.'
      )
    );
    return;
  }
  next();
}

function getDemoSellerToken(req: Request): string {
  const raw = req.headers['x-demo-seller-token'];
  return typeof raw === 'string' ? raw.trim() : '';
}

function makeSlug(brand: string, model: string, suffix: string): string {
  const base = `${brand}-${model}-${suffix}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 140);
  return base || `demo-phone-${suffix}`;
}

/* ---------------- Public Read Routes ---------------- */

demoRouter.get('/demo/status', (_req, res) => {
  res.json(demoStore.getStatus());
});

demoRouter.get('/demo/listings', (req, res) => {
  const sellerFilter = typeof req.query.demoSellerId === 'string' ? req.query.demoSellerId.trim() : '';
  if (!demoStore.isDemoModeEnabled()) {
    res.json({ demoModeEnabled: false, items: [] });
    return;
  }

  let includeInactive = false;
  if (sellerFilter && ID_REGEX.test(sellerFilter)) {
    const seller = demoStore.getSellerById(sellerFilter);
    const token = getDemoSellerToken(req);
    if (seller && constantTimeTokenMatches(token, seller.ownerTokenHash)) {
      includeInactive = true;
    }
  }

  const items = demoStore.listListings({
    includeInactive,
    demoSellerId: sellerFilter && ID_REGEX.test(sellerFilter) ? sellerFilter : undefined,
  });
  res.json({ demoModeEnabled: true, items });
});

demoRouter.get('/demo/sellers/:id', (req, res, next) => {
  const id = req.params.id;
  if (!ID_REGEX.test(id)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Invalid demo seller ID.'));
    return;
  }
  const seller = demoStore.getSellerById(id);
  if (!seller) {
    next(new AppError(404, 'NOT_FOUND', 'Demo seller profile not found.'));
    return;
  }
  const token = getDemoSellerToken(req);
  if (constantTimeTokenMatches(token, seller.ownerTokenHash)) {
    res.json({
      seller: {
        ...toPublicSeller(seller),
        phoneNumber: seller.phoneNumber,
        email: seller.email,
      },
      isOwner: true,
    });
    return;
  }
  res.json({ seller: toPublicSeller(seller), isOwner: false });
});

demoRouter.get('/demo/uploads/:fileName', (req, res, next) => {
  const fileName = req.params.fileName;
  if (!DEMO_UPLOAD_FILE_REGEX.test(fileName)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Invalid image file name.'));
    return;
  }
  const resolvedBase = path.resolve(getUploadsDir());
  const filePath = path.resolve(resolvedBase, fileName);
  if (!filePath.startsWith(resolvedBase + path.sep)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Invalid image file path.'));
    return;
  }
  if (!fs.existsSync(filePath)) {
    next(new AppError(404, 'NOT_FOUND', 'Demo uploaded image not found.'));
    return;
  }
  const mime = fileName.endsWith('.png')
    ? 'image/png'
    : fileName.endsWith('.webp')
      ? 'image/webp'
      : 'image/jpeg';
  res.setHeader('Content-Type', mime);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.sendFile(filePath);
});

/* ---------------- No-Auth Demo Seller Operations (Strictly Demo Records Only) ---------------- */

demoRouter.post('/demo/sellers', demoWriteLimiter, requireDemoModeEnabled, (req, res, next) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const sellerName = cleanString(body.sellerName, 120);
  const location = cleanString(body.location, 120);
  const sellerType = body.sellerType === 'business' ? 'business' : body.sellerType === 'individual' ? 'individual' : null;
  const phoneRaw = cleanString(body.phoneNumber, 32);
  const emailRaw = cleanString(body.email, 254);

  if (sellerName.length < 2) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Seller name must be at least 2 characters.'));
    return;
  }
  if (location.length < 2) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Location is required (at least 2 characters).'));
    return;
  }
  if (!sellerType) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Seller type must be individual or business.'));
    return;
  }
  if (emailRaw && !EMAIL_REGEX.test(emailRaw)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Enter a valid email address or leave email blank.'));
    return;
  }

  try {
    const created = demoStore.createSeller({
      sellerName,
      phoneNumber: phoneRaw || null,
      email: emailRaw || null,
      location,
      sellerType,
    });
    res.status(201).json(created);
  } catch (err) {
    next(
      new AppError(
        429,
        'DEMO_CAPACITY_REACHED',
        err instanceof Error ? err.message : 'Demo seller capacity reached.'
      )
    );
  }
});

demoRouter.patch('/demo/sellers/:id', demoWriteLimiter, requireDemoModeEnabled, (req, res, next) => {
  const id = req.params.id;
  if (!ID_REGEX.test(id)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Invalid demo seller ID.'));
    return;
  }
  const existing = demoStore.getSellerById(id);
  if (!existing) {
    next(new AppError(404, 'NOT_FOUND', 'Demo seller profile not found.'));
    return;
  }
  if (!constantTimeTokenMatches(getDemoSellerToken(req), existing.ownerTokenHash)) {
    next(new AppError(403, 'FORBIDDEN', 'Only the creator of this demo seller profile can edit it.'));
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const patch: Partial<{
    sellerName: string;
    phoneNumber: string | null;
    email: string | null;
    location: string;
    sellerType: 'individual' | 'business';
  }> = {};

  if (body.sellerName !== undefined) {
    const name = cleanString(body.sellerName, 120);
    if (name.length < 2) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Seller name must be at least 2 characters.'));
      return;
    }
    patch.sellerName = name;
  }
  if (body.location !== undefined) {
    const loc = cleanString(body.location, 120);
    if (loc.length < 2) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Location must be at least 2 characters.'));
      return;
    }
    patch.location = loc;
  }
  if (body.sellerType === 'individual' || body.sellerType === 'business') {
    patch.sellerType = body.sellerType;
  }
  if (body.phoneNumber !== undefined) {
    patch.phoneNumber = cleanString(body.phoneNumber, 32) || null;
  }
  if (body.email !== undefined) {
    const email = cleanString(body.email, 254);
    if (email && !EMAIL_REGEX.test(email)) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Enter a valid email address or leave it blank.'));
      return;
    }
    patch.email = email || null;
  }

  const updated = demoStore.updateSeller(id, patch);
  res.json({ seller: updated });
});

demoRouter.post(
  '/demo/uploads',
  demoUploadLimiter,
  requireDemoModeEnabled,
  express.json({ limit: '8mb' }),
  (req, res, next) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : '';
    if (!dataUrl) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Missing image data payload.'));
      return;
    }
    try {
      const saved = demoStore.saveUploadedImage(dataUrl);
      res.status(201).json(saved);
    } catch (err) {
      next(
        new AppError(
          400,
          'INVALID_UPLOAD',
          err instanceof Error ? err.message : 'Unable to validate uploaded image.'
        )
      );
    }
  }
);

function parseValidatedListingFields(
  body: Record<string, unknown>,
  fallbackLocation: string
): {
  error?: string;
  data?: Omit<
    DemoMarketplaceListing,
    'id' | 'slug' | 'demoSellerId' | 'sellerName' | 'sellerType' | 'isDemo' | 'createdAt' | 'updatedAt'
  >;
} {
  const brand = cleanString(body.brand, 64);
  const model = cleanString(body.model, 120);
  const color = cleanString(body.color, 64) || 'Obsidian';
  const location = cleanString(body.sellerLocation, 120) || fallbackLocation;
  const ramGb = Math.round(Number(body.ramGb));
  const storageGb = Math.round(Number(body.storageGb));
  const priceInr = Math.round(Number(body.priceInr));
  const origRaw = body.originalPriceInr;
  const originalPriceInr =
    origRaw !== undefined && origRaw !== null && origRaw !== '' ? Math.round(Number(origRaw)) : null;
  const stockQty = Math.max(0, Math.min(10000, Math.round(Number(body.stockQty ?? 1))));
  const batteryCapacityMah = Math.max(
    500,
    Math.min(20000, Math.round(Number(body.batteryCapacityMah ?? 5000)))
  );
  const batteryHealthRaw = body.batteryHealthPct;
  const batteryHealthPct =
    batteryHealthRaw !== undefined && batteryHealthRaw !== null && batteryHealthRaw !== ''
      ? Math.max(0, Math.min(100, Math.round(Number(batteryHealthRaw))))
      : null;

  const listingType = ALLOWED_LISTING_TYPES.has(String(body.listingType))
    ? (String(body.listingType) as DemoMarketplaceListing['listingType'])
    : 'used';
  const conditionGrade = ALLOWED_CONDITIONS.has(String(body.conditionGrade))
    ? (String(body.conditionGrade) as DemoMarketplaceListing['conditionGrade'])
    : 'excellent';
  const batterySource = ALLOWED_BATTERY_SOURCES.has(String(body.batterySource))
    ? (String(body.batterySource) as DemoMarketplaceListing['batterySource'])
    : 'seller_declared';
  const deliveryMode = ALLOWED_DELIVERY_MODES.has(String(body.deliveryMode))
    ? (String(body.deliveryMode) as DemoMarketplaceListing['deliveryMode'])
    : 'both';

  if (brand.length < 1) return { error: 'Brand is required.' };
  if (model.length < 2) return { error: 'Model is required (at least 2 characters).' };
  if (!Number.isFinite(ramGb) || ramGb < 1 || ramGb > 64) return { error: 'RAM must be between 1 and 64 GB.' };
  if (!Number.isFinite(storageGb) || storageGb < 8 || storageGb > 4096) {
    return { error: 'Storage must be between 8 and 4096 GB.' };
  }
  if (!Number.isFinite(priceInr) || priceInr < 100 || priceInr > 10000000) {
    return { error: 'Price must be between ₹100 and ₹1,00,00,000.' };
  }
  if (originalPriceInr !== null && (!Number.isFinite(originalPriceInr) || originalPriceInr < 0 || originalPriceInr > 10000000)) {
    return { error: 'Original price must be a valid INR amount.' };
  }

  const rawMediaUrls = Array.isArray(body.mediaUrls) ? body.mediaUrls : [];
  const safeMediaUrls = rawMediaUrls
    .map((u) => (typeof u === 'string' ? u.trim() : ''))
    .filter(isSafeImageUrl)
    .slice(0, 6);
  const imageUrlCandidate = typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '';
  const primaryImageUrl = isSafeImageUrl(imageUrlCandidate)
    ? imageUrlCandidate
    : safeMediaUrls[0] || '/src/assets/images/phone_flagship_titanium_1798011279019.jpg';
  const finalMediaUrls =
    safeMediaUrls.length > 0
      ? [primaryImageUrl, ...safeMediaUrls.filter((u) => u !== primaryImageUrl)].slice(0, 6)
      : [primaryImageUrl];

  const titleInput = cleanString(body.title, 160);
  const variantInput = cleanString(body.variant, 120);
  return {
    data: {
      brand,
      model,
      variant: variantInput || `${ramGb}GB / ${storageGb}GB · ${color}`,
      title: titleInput || `${brand} ${model} (${ramGb}GB / ${storageGb}GB)`,
      listingType,
      conditionGrade,
      ramGb,
      storageGb,
      color,
      displaySpec: cleanString(body.displaySpec, 120) || 'AMOLED Display',
      processor: cleanString(body.processor, 120) || 'Not specified',
      cameraSpec: cleanString(body.cameraSpec, 160) || 'Not specified',
      batteryCapacityMah,
      batteryHealthPct,
      batterySource,
      os: cleanString(body.os, 64) || 'Android',
      network: cleanString(body.network, 80) || '5G Dual SIM',
      priceInr,
      originalPriceInr,
      isNegotiable: Boolean(body.isNegotiable),
      sellerLocation: location,
      deliveryMode,
      stockQty,
      description: cleanString(body.description, 1200) || 'DEMO listing created by a temporary demo seller.',
      imageUrl: primaryImageUrl,
      imageAlt: cleanString(body.imageAlt, 240) || `${brand} ${model}`,
      mediaUrls: finalMediaUrls,
      countryCode: 'IN',
      isActive: body.isActive !== false,
    },
  };
}

demoRouter.post('/demo/listings', demoWriteLimiter, requireDemoModeEnabled, (req, res, next) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const demoSellerId = cleanString(body.demoSellerId, 128);
  if (!ID_REGEX.test(demoSellerId)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Create a Demo Seller profile before adding a listing.'));
    return;
  }
  const seller = demoStore.getSellerById(demoSellerId);
  if (!seller) {
    next(new AppError(404, 'NOT_FOUND', 'Demo seller profile not found.'));
    return;
  }
  if (!constantTimeTokenMatches(getDemoSellerToken(req), seller.ownerTokenHash)) {
    next(new AppError(403, 'FORBIDDEN', 'Invalid demo seller token for this profile.'));
    return;
  }

  const parsed = parseValidatedListingFields(body, seller.location);
  if (parsed.error || !parsed.data) {
    next(new AppError(400, 'VALIDATION_ERROR', parsed.error ?? 'Invalid listing details.'));
    return;
  }

  const now = new Date().toISOString();
  const id = `demo_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
  const displaySellerName = seller.sellerName.includes('DEMO')
    ? seller.sellerName
    : `${seller.sellerName} (DEMO)`;

  try {
    const created = demoStore.createListing({
      ...parsed.data,
      id,
      slug: makeSlug(parsed.data.brand, parsed.data.model, id.slice(-6)),
      demoSellerId: seller.id,
      sellerName: displaySellerName,
      sellerType: seller.sellerType,
      isDemo: true,
      createdAt: now,
      updatedAt: now,
    });

    res.status(201).json({ listing: created });
  } catch (err) {
    next(
      new AppError(
        429,
        'DEMO_CAPACITY_REACHED',
        err instanceof Error ? err.message : 'Demo listing capacity reached.'
      )
    );
  }
});

demoRouter.patch('/demo/listings/:id', demoWriteLimiter, requireDemoModeEnabled, (req, res, next) => {
  const id = req.params.id;
  if (!ID_REGEX.test(id)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Invalid demo listing ID.'));
    return;
  }
  const existing = demoStore.getListingById(id);
  if (!existing) {
    next(new AppError(404, 'NOT_FOUND', 'Demo listing not found.'));
    return;
  }
  const seller = demoStore.getSellerById(existing.demoSellerId);
  if (!seller || !constantTimeTokenMatches(getDemoSellerToken(req), seller.ownerTokenHash)) {
    next(new AppError(403, 'FORBIDDEN', 'Only the demo seller who created this listing can edit it.'));
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const merged = { ...existing, ...body };
  const parsed = parseValidatedListingFields(merged, seller.location);
  if (parsed.error || !parsed.data) {
    next(new AppError(400, 'VALIDATION_ERROR', parsed.error ?? 'Invalid listing details.'));
    return;
  }

  const updated = demoStore.updateListing(id, (prev) => ({
    ...prev,
    ...parsed.data!,
    slug: makeSlug(parsed.data!.brand, parsed.data!.model, prev.id.slice(-6)),
    sellerName: prev.sellerName,
    sellerType: prev.sellerType,
    demoSellerId: prev.demoSellerId,
    isDemo: true,
  }));

  res.json({ listing: updated });
});

demoRouter.delete('/demo/listings/:id', demoWriteLimiter, requireDemoModeEnabled, (req, res, next) => {
  const id = req.params.id;
  if (!ID_REGEX.test(id)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Invalid demo listing ID.'));
    return;
  }
  const existing = demoStore.getListingById(id);
  if (!existing) {
    next(new AppError(404, 'NOT_FOUND', 'Demo listing not found.'));
    return;
  }
  const seller = demoStore.getSellerById(existing.demoSellerId);
  if (!seller || !constantTimeTokenMatches(getDemoSellerToken(req), seller.ownerTokenHash)) {
    next(new AppError(403, 'FORBIDDEN', 'Only the demo seller who created this listing can delete it.'));
    return;
  }
  demoStore.deleteListing(id);
  res.json({ deleted: true, id });
});

/* ---------------- Admin-Only Demo Data Management ---------------- */

demoRouter.get('/demo/admin/overview', requireDemoAdmin, (_req, res) => {
  res.json({
    demoModeEnabled: demoStore.isDemoModeEnabled(),
    sellers: demoStore.listSellersForAdmin(),
    listings: demoStore.listListings({ includeInactive: true }),
  });
});

demoRouter.patch('/demo/admin/settings', requireDemoAdmin, (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const enabled = Boolean(body.demoModeEnabled);
  const updated = demoStore.setDemoModeEnabled(enabled);
  res.json({ demoModeEnabled: updated.demoModeEnabled, updatedAt: updated.updatedAt });
});

demoRouter.post('/demo/admin/reset', requireDemoAdmin, (_req, res) => {
  const result = demoStore.resetAllDemoData();
  res.json({ reset: true, ...result });
});

demoRouter.delete('/demo/admin/sellers/:id', requireDemoAdmin, (req, res, next) => {
  const id = req.params.id;
  if (!ID_REGEX.test(id)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Invalid demo seller ID.'));
    return;
  }
  const result = demoStore.deleteSellerAndListings(id);
  if (!result.deletedSeller) {
    next(new AppError(404, 'NOT_FOUND', 'Demo seller profile not found.'));
    return;
  }
  res.json(result);
});

demoRouter.delete('/demo/admin/listings/:id', requireDemoAdmin, (req, res, next) => {
  const id = req.params.id;
  if (!ID_REGEX.test(id)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Invalid demo listing ID.'));
    return;
  }
  const deleted = demoStore.deleteListing(id);
  if (!deleted) {
    next(new AppError(404, 'NOT_FOUND', 'Demo listing not found.'));
    return;
  }
  res.json({ deleted: true, id });
});
