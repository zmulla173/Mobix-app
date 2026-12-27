import type { NextFunction, Request, Response } from 'express';
import { AppError } from './errors.ts';

interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
}

const MAX_TRACKED_KEYS = 5_000;

/**
 * Simple in-memory sliding window rate limiter for sensitive routes (auth/bootstrap/uploads/AI).
 */
export function createRateLimiter(options: RateLimitOptions) {
  const hits = new Map<string, number[]>();

  return (req: Request, res: Response, next: NextFunction): void => {
    const key = `${options.keyPrefix ?? 'rl'}:${req.ip ?? 'unknown'}`;
    const now = Date.now();
    const cutoff = now - options.windowMs;

    if (hits.size > 500) {
      for (const [trackedKey, timestamps] of hits.entries()) {
        if (timestamps.length === 0 || timestamps[timestamps.length - 1] <= cutoff) {
          hits.delete(trackedKey);
        }
      }
    }

    if (!hits.has(key) && hits.size >= MAX_TRACKED_KEYS) {
      const oldestKey = hits.keys().next().value;
      if (oldestKey !== undefined) hits.delete(oldestKey);
    }

    const recent = (hits.get(key) ?? []).filter((ts) => ts > cutoff);

    if (recent.length >= options.maxRequests) {
      hits.set(key, recent);
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + options.windowMs - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      next(
        new AppError(
          429,
          'TOO_MANY_REQUESTS',
          'Too many requests. Please wait before trying again.',
          { retryAfter: retryAfterSec }
        )
      );
      return;
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}
