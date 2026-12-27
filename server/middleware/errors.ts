import type { NextFunction, Request, Response } from 'express';
import type { ApiErrorPayload } from '../../src/types/domain.ts';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    statusCode: number,
    code: string,
    message: string,
    details?: Record<string, unknown>
  ) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function notImplementedHandler(feature: string, targetStage: number) {
  return (req: Request, res: Response): void => {
    const payload: ApiErrorPayload = {
      code: 'NOT_IMPLEMENTED',
      message: `${feature} endpoint contract is registered and scheduled for Stage ${targetStage}.`,
      requestId: req.requestId,
      details: { stage: targetStage, method: req.method, path: req.originalUrl },
    };
    res.status(501).json(payload);
  };
}

export function apiNotFoundHandler(req: Request, res: Response): void {
  const payload: ApiErrorPayload = {
    code: 'NOT_FOUND',
    message: `API route not found: ${req.method} ${req.originalUrl}`,
    requestId: req.requestId,
  };
  res.status(404).json(payload);
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    const payload: ApiErrorPayload = {
      code: err.code,
      message: err.message,
      requestId: req.requestId,
      ...(err.details ? { details: err.details } : {}),
    };
    res.status(err.statusCode).json(payload);
    return;
  }

  // Handle Express JSON body-parser errors cleanly (invalid JSON / oversized body).
  if (typeof err === 'object' && err !== null && 'type' in err) {
    const parserErr = err as { type?: string; status?: number };
    if (parserErr.type === 'entity.too.large') {
      res.status(413).json({
        code: 'PAYLOAD_TOO_LARGE',
        message: 'Request body exceeds the maximum allowed size.',
        requestId: req.requestId,
      } satisfies ApiErrorPayload);
      return;
    }
    if (parserErr.type === 'entity.parse.failed') {
      res.status(400).json({
        code: 'INVALID_JSON',
        message: 'Request body contains malformed JSON.',
        requestId: req.requestId,
      } satisfies ApiErrorPayload);
      return;
    }
  }

  // Do not leak internal stack traces to API callers.
  res.status(500).json({
    code: 'INTERNAL_ERROR',
    message: 'An unexpected server error occurred.',
    requestId: req.requestId,
  } satisfies ApiErrorPayload);
}
