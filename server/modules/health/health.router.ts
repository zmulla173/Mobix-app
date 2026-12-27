import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { loadServerConfig } from '../../config/env.ts';
import { AppError } from '../../middleware/errors.ts';

export const healthRouter = Router();

const API_ROUTE_INDEX = [
  { group: 'Health', routes: ['GET /api/v1/health', 'GET /api/v1/openapi.yaml', 'GET /api/v1/docs'] },
  {
    group: 'Auth (Stage 6)',
    routes: [
      'POST /api/v1/auth/register',
      'POST /api/v1/auth/login',
      'POST /api/v1/auth/logout',
      'GET /api/v1/auth/me',
      'POST /api/v1/sellers/verification',
    ],
  },
  {
    group: 'Catalog (Stage 7)',
    routes: [
      'GET /api/v1/phones',
      'POST /api/v1/phones',
      'GET /api/v1/phones/suggestions',
      'GET /api/v1/phones/:id',
      'PATCH /api/v1/phones/:id',
      'DELETE /api/v1/phones/:id',
      'GET /api/v1/banners',
    ],
  },
  {
    group: 'Moderation (Stage 7)',
    routes: ['GET /api/v1/moderation/queue', 'POST /api/v1/moderation/:id/decision'],
  },
  {
    group: 'Cart, Orders & Payments (Stage 8)',
    routes: [
      'GET /api/v1/delivery/check',
      'GET /api/v1/wishlist',
      'POST /api/v1/wishlist',
      'GET /api/v1/cart',
      'POST /api/v1/cart',
      'POST /api/v1/reservations',
      'GET /api/v1/orders',
      'POST /api/v1/orders',
      'GET /api/v1/orders/:id',
      'POST /api/v1/payments/create-intent',
      'POST /api/v1/payments/verify',
    ],
  },
  {
    group: 'Trade-In & Post-Sale (Stage 9)',
    routes: [
      'GET /api/v1/sell-requests',
      'POST /api/v1/sell-requests',
      'POST /api/v1/sell-requests/estimate',
      'POST /api/v1/exchanges',
      'POST /api/v1/exchanges/:id/inspect',
      'POST /api/v1/returns',
      'POST /api/v1/reviews',
      'GET /api/v1/support/tickets',
      'POST /api/v1/support/tickets',
    ],
  },
  {
    group: 'Admin & Maintenance (Stages 6-9)',
    routes: ['GET /api/v1/admin/reports/sales', 'POST /api/v1/admin/maintenance'],
  },
  {
    group: 'AI & Knowledge (Stages 11-12)',
    routes: [
      'POST /api/v1/ai/chat',
      'POST /api/v1/ai/confirm',
      'GET /api/v1/knowledge/documents',
      'POST /api/v1/knowledge/documents',
    ],
  },
] as const;

healthRouter.get('/health', (_req, res) => {
  const cfg = loadServerConfig();
  res.json({
    status: 'ok',
    service: 'mobix-api',
    version: '0.1.0-stage5',
    environment: cfg.nodeEnv,
    paymentMode: cfg.paymentMode,
    providers: {
      database: cfg.dbProvider,
      ai: cfg.aiProvider,
      vector: cfg.vectorProvider,
    },
    timestamp: new Date().toISOString(),
  });
});

healthRouter.get('/openapi.yaml', (_req, res, next) => {
  try {
    const docsDir = path.resolve(process.cwd(), 'docs');
    const specPath = path.resolve(docsDir, 'openapi.yaml');
    if (!specPath.startsWith(docsDir + path.sep) || !fs.existsSync(specPath)) {
      next(new AppError(404, 'SPEC_NOT_FOUND', 'OpenAPI specification file was not found.'));
      return;
    }
    const content = fs.readFileSync(specPath, 'utf8');
    res.type('application/yaml; charset=utf-8').send(content);
  } catch (err) {
    next(err);
  }
});

healthRouter.get('/docs', (_req, res) => {
  res.json({
    title: 'Mobix Marketplace API',
    openapiSpec: '/api/v1/openapi.yaml',
    groups: API_ROUTE_INDEX,
  });
});
