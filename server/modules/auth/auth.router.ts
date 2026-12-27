import crypto from 'node:crypto';
import { Router } from 'express';
import { validateRegistration } from '../../../src/config/checkoutValidation.ts';
import { UserRole } from '../../../src/types/roles.ts';
import { requireAuth } from '../../middleware/auth.ts';
import { AppError } from '../../middleware/errors.ts';
import { createRateLimiter } from '../../middleware/rateLimit.ts';
import { auditStore } from '../audit/audit.store.ts';
import { authStore, toPublicProfile, verifyPassword } from './auth.store.ts';
import { issueSessionToken } from './token.ts';

export const authRouter = Router();

const authLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: 'auth',
});

const bootstrapLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 5,
  keyPrefix: 'auth-bootstrap',
});

authRouter.post('/auth/register', authLimiter, (req, res, next) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const fullName = typeof body.fullName === 'string' ? body.fullName : '';
  const email = typeof body.email === 'string' ? body.email : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const consentAccepted = body.consentAccepted === true;

  const validation = validateRegistration({ fullName, email, password, consentAccepted });
  if (!validation.valid) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Registration details are invalid.', validation.errors));
    return;
  }

  if (authStore.findByEmail(email)) {
    next(new AppError(409, 'EMAIL_EXISTS', 'An account with this email already exists.'));
    return;
  }

  // Never trust client-supplied role — every self-registered account starts as BUYER.
  const user = authStore.createUser({
    fullName,
    email,
    password,
    role: UserRole.BUYER,
    consentAt: new Date().toISOString(),
  });

  const { token } = issueSessionToken({ userId: user.id, role: user.role });

  auditStore.record({
    actorId: user.id,
    actorRole: user.role,
    action: 'auth:register',
    resourceType: 'user',
    resourceId: user.id,
    outcome: 'success',
    requestId: req.requestId,
  });

  res.status(201).json({
    user: toPublicProfile(user),
    token,
    tokenType: 'Bearer',
  });
});

authRouter.post('/auth/login', authLimiter, (req, res, next) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = typeof body.email === 'string' ? body.email : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (!email.trim() || !password) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Email and password are required.'));
    return;
  }

  const user = authStore.findByEmail(email);
  if (!user || !user.isActive || !verifyPassword(password, user.passwordHash, user.passwordSalt)) {
    auditStore.record({
      actorId: user?.id ?? null,
      actorRole: user?.role ?? null,
      action: 'auth:login',
      resourceType: 'user',
      resourceId: user?.id ?? null,
      outcome: 'failure',
      requestId: req.requestId,
    });
    next(new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.'));
    return;
  }

  const { token } = issueSessionToken({ userId: user.id, role: user.role });

  auditStore.record({
    actorId: user.id,
    actorRole: user.role,
    action: 'auth:login',
    resourceType: 'user',
    resourceId: user.id,
    outcome: 'success',
    requestId: req.requestId,
  });

  res.json({
    user: toPublicProfile(user),
    token,
    tokenType: 'Bearer',
  });
});

/**
 * One-time first-run Super Admin claim route.
 * Permanently locks once any admin/super_admin exists.
 */
authRouter.post('/auth/bootstrap-admin', bootstrapLimiter, (req, res, next) => {
  if (process.env.NODE_ENV === 'production') {
    next(
      new AppError(
        403,
        'BOOTSTRAP_DISABLED_IN_PRODUCTION',
        'Admin bootstrap endpoint is disabled in production.'
      )
    );
    return;
  }

  if (authStore.hasAdminUser()) {
    next(new AppError(403, 'BOOTSTRAP_LOCKED', 'Admin account has already been initialized.'));
    return;
  }

  const envPasscode = process.env.MOBIX_ADMIN_BOOTSTRAP_PASSCODE?.trim() ?? '';
  if (envPasscode.length < 24) {
    next(
      new AppError(
        403,
        'BOOTSTRAP_PASSCODE_UNCONFIGURED',
        'MOBIX_ADMIN_BOOTSTRAP_PASSCODE (>= 24 characters) must be configured to bootstrap an admin.'
      )
    );
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const provided = typeof body.passcode === 'string' ? body.passcode : '';
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(envPasscode, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    next(new AppError(403, 'INVALID_PASSCODE', 'Bootstrap passcode does not match.'));
    return;
  }

  const fullName = typeof body.fullName === 'string' ? body.fullName : '';
  const email = typeof body.email === 'string' ? body.email : '';
  const password = typeof body.password === 'string' ? body.password : '';
  const consentAccepted = body.consentAccepted === true;

  const validation = validateRegistration({ fullName, email, password, consentAccepted });
  if (!validation.valid) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Admin bootstrap details are invalid.', validation.errors));
    return;
  }

  const admin = authStore.createUser({
    fullName,
    email,
    password,
    role: UserRole.SUPER_ADMIN,
    consentAt: new Date().toISOString(),
  });
  const { token } = issueSessionToken({ userId: admin.id, role: admin.role });

  auditStore.record({
    actorId: admin.id,
    actorRole: admin.role,
    action: 'auth:bootstrap_admin',
    resourceType: 'user',
    resourceId: admin.id,
    outcome: 'success',
    requestId: req.requestId,
  });

  res.status(201).json({
    user: toPublicProfile(admin),
    token,
    tokenType: 'Bearer',
  });
});

authRouter.post('/auth/logout', requireAuth, (req, res) => {
  if (req.auth) {
    authStore.revokeSession(req.auth.sessionId);
    auditStore.record({
      actorId: req.auth.userId,
      actorRole: req.auth.role,
      action: 'auth:logout',
      resourceType: 'session',
      resourceId: req.auth.sessionId,
      outcome: 'success',
      requestId: req.requestId,
    });
  }
  res.json({ status: 'logged_out' });
});

authRouter.get('/auth/me', requireAuth, (req, res, next) => {
  const user = req.auth ? authStore.findById(req.auth.userId) : null;
  if (!user) {
    next(new AppError(404, 'USER_NOT_FOUND', 'Account not found.'));
    return;
  }
  res.json({ user: toPublicProfile(user) });
});

authRouter.post('/sellers/verification', requireAuth, (req, res, next) => {
  if (!req.auth) {
    next(new AppError(401, 'UNAUTHENTICATED', 'Authentication required.'));
    return;
  }
  const body = (req.body ?? {}) as Record<string, unknown>;
  const sellerType = body.sellerType === 'business' ? 'business' : 'individual';
  const businessName = typeof body.businessName === 'string' ? body.businessName : null;

  if (sellerType === 'business' && (!businessName || businessName.trim().length < 2)) {
    next(new AppError(400, 'VALIDATION_ERROR', 'Business name is required for business sellers.'));
    return;
  }

  const verification = authStore.createVerification({
    userId: req.auth.userId,
    sellerType,
    businessName,
  });

  auditStore.record({
    actorId: req.auth.userId,
    actorRole: req.auth.role,
    action: 'seller:verification_submit',
    resourceType: 'seller_verification',
    resourceId: verification.id,
    outcome: 'success',
    requestId: req.requestId,
  });

  res.status(201).json({
    verification,
    policyNote: 'Required KYC document checklist remains [TBD] (see docs/decisions-tbd.md).',
  });
});

authRouter.get('/sellers/verification/me', requireAuth, (req, res) => {
  const verification = req.auth
    ? authStore.getLatestVerificationByUser(req.auth.userId)
    : null;
  res.json({ verification });
});
