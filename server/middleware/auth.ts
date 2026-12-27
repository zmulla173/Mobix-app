import type { NextFunction, Request, Response } from 'express';
import { hasPermission } from '../../src/types/roles.ts';
import type { Permission, UserRole } from '../../src/types/roles.ts';
import { auditStore } from '../modules/audit/audit.store.ts';
import { authStore } from '../modules/auth/auth.store.ts';
import { verifySessionToken } from '../modules/auth/token.ts';
import { AppError } from './errors.ts';

export interface AuthContext {
  userId: string;
  sessionId: string;
  role: UserRole;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header) return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    next(new AppError(401, 'UNAUTHENTICATED', 'Authentication token is required.'));
    return;
  }

  const payload = verifySessionToken(token);
  if (!payload || authStore.isSessionRevoked(payload.sid)) {
    next(new AppError(401, 'INVALID_SESSION', 'Session token is invalid, revoked, or expired.'));
    return;
  }

  const user = authStore.findById(payload.sub);
  if (!user || !user.isActive) {
    next(new AppError(401, 'ACCOUNT_INACTIVE', 'Account is unavailable or disabled.'));
    return;
  }

  // Always trust live server role in store, not stale token role claim.
  req.auth = {
    userId: user.id,
    sessionId: payload.sid,
    role: user.role,
    email: user.email,
  };
  next();
}

export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    next();
    return;
  }
  const payload = verifySessionToken(token);
  if (payload && !authStore.isSessionRevoked(payload.sid)) {
    const user = authStore.findById(payload.sub);
    if (user && user.isActive) {
      req.auth = {
        userId: user.id,
        sessionId: payload.sid,
        role: user.role,
        email: user.email,
      };
    }
  }
  next();
}

export function requirePermission(permission: Permission) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Authentication token is required.'));
      return;
    }
    if (!hasPermission(req.auth.role, permission)) {
      auditStore.record({
        actorId: req.auth.userId,
        actorRole: req.auth.role,
        action: `permission_denied:${permission}`,
        resourceType: 'route',
        resourceId: req.originalUrl,
        outcome: 'denied',
        requestId: req.requestId,
      });
      next(new AppError(403, 'FORBIDDEN', 'You do not have permission for this action.'));
      return;
    }
    next();
  };
}

export function requireOwnershipOrPermission(
  getOwnerId: (req: Request) => string | null,
  fallbackPermission: Permission
) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.auth) {
      next(new AppError(401, 'UNAUTHENTICATED', 'Authentication token is required.'));
      return;
    }
    const ownerId = getOwnerId(req);
    if (ownerId && ownerId === req.auth.userId) {
      next();
      return;
    }
    if (hasPermission(req.auth.role, fallbackPermission)) {
      next();
      return;
    }
    auditStore.record({
      actorId: req.auth.userId,
      actorRole: req.auth.role,
      action: `ownership_denied:${fallbackPermission}`,
      resourceType: 'route',
      resourceId: req.originalUrl,
      outcome: 'denied',
      requestId: req.requestId,
    });
    next(new AppError(403, 'FORBIDDEN', 'You do not own this resource.'));
  };
}
