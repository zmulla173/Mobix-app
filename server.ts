import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createApp } from './server/app.ts';
import { assertProductionSecretsConfigured, loadServerConfig } from './server/config/env.ts';

async function bootstrap() {
  const config = loadServerConfig();
  if (
    config.isProduction &&
    (process.env.SESSION_SECRET?.trim() ?? '').length < 32 &&
    process.env.MOBIX_STRICT_SECRETS !== 'true'
  ) {
    process.env.SESSION_SECRET = crypto.randomBytes(32).toString('hex');
    console.warn(
      'Mobix warning: SESSION_SECRET is not set; using an ephemeral per-instance CSPRNG secret. Set SESSION_SECRET (>= 32 chars) in Cloud Run for persistent sessions across restarts and replicas.'
    );
  }
  assertProductionSecretsConfigured(config);
  const app = createApp();

  if (!config.isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexPath = path.resolve(distDir, 'index.html');
    app.use(
      express.static(distDir, {
        etag: true,
        lastModified: true,
        setHeaders: (res, filePath) => {
          const normalized = filePath.replace(/\\/g, '/');
          if (normalized.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          } else if (
            normalized.includes('/assets/') &&
            /\.(js|mjs|css|woff2?|ttf)$/i.test(normalized)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(jpg|jpeg|png|webp|avif|svg|ico)$/i.test(normalized)) {
            res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
          }
        },
      })
    );
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ code: 'NOT_FOUND', message: 'API route not found.' });
        return;
      }
      if (fs.existsSync(indexPath)) {
        res.setHeader('Cache-Control', 'no-cache, must-revalidate');
        res.sendFile(indexPath);
      } else {
        res.status(503).send('Production build not found. Run npm run build first.');
      }
    });
  }

  app.listen(config.port, '0.0.0.0', () => {
    console.log(`Mobix server listening on http://0.0.0.0:${config.port} (${config.nodeEnv})`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start Mobix server:', err);
  process.exit(1);
});
