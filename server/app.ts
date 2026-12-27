import compression from 'compression';
import express from 'express';
import { apiNotFoundHandler, errorHandler } from './middleware/errors.ts';
import { requestIdMiddleware } from './middleware/requestId.ts';
import { securityHeadersMiddleware } from './middleware/securityHeaders.ts';
import { adminRouter } from './modules/admin/admin.router.ts';
import { aiRouter } from './modules/ai/ai.router.ts';
import { authRouter } from './modules/auth/auth.router.ts';
import { biRouter } from './modules/bi/bi.router.ts';
import { cartOrdersRouter } from './modules/cart-orders/cartOrders.router.ts';
import { catalogRouter } from './modules/catalog/catalog.router.ts';
import { copilotRouter } from './modules/copilot/copilot.router.ts';
import { demoRouter } from './modules/demo/demo.router.ts';
import { healthRouter } from './modules/health/health.router.ts';
import { knowledgeRouter } from './modules/knowledge/knowledge.router.ts';
import { moderationRouter } from './modules/moderation/moderation.router.ts';
import { paymentsRouter } from './modules/payments/payments.router.ts';
import { postSaleRouter } from './modules/post-sale/postSale.router.ts';
import { tradeInRouter } from './modules/trade-in/tradeIn.router.ts';

/**
 * Creates the Mobix Express application (NestJS-style modular routing).
 * Shared by server.ts and Stage 5+ HTTP integration tests.
 */
export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(requestIdMiddleware);
  app.use(securityHeadersMiddleware);
  app.use(compression({ threshold: 1024 }));
  const globalJsonParser = express.json({ limit: '1mb' });
  app.use((req, res, next) => {
    if (req.path === '/api/v1/demo/uploads' && req.method === 'POST') {
      next();
      return;
    }
    globalJsonParser(req, res, next);
  });

  const apiV1 = express.Router();
  apiV1.use((_req, res, next) => {
    res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
    next();
  });
  apiV1.use(healthRouter);
  apiV1.use(authRouter);
  apiV1.use(catalogRouter);
  apiV1.use(demoRouter);
  apiV1.use(moderationRouter);
  apiV1.use(cartOrdersRouter);
  apiV1.use(paymentsRouter);
  apiV1.use(tradeInRouter);
  apiV1.use(postSaleRouter);
  apiV1.use(adminRouter);
  apiV1.use(biRouter);
  apiV1.use(copilotRouter);
  apiV1.use(aiRouter);
  apiV1.use(knowledgeRouter);

  app.use('/api/v1', apiV1);
  app.use('/api', apiNotFoundHandler);
  app.use(errorHandler);

  return app;
}
