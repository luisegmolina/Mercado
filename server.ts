import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import express from 'express';
import { createServer as createViteServer } from 'vite';
import { createApp, injectStoreOpenGraph } from './server/app';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

async function startServer() {
  const { app, store } = createApp();

  if (!IS_PROD) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const indexHtmlPath = path.join(distDir, 'index.html');
    const baseIndexHtml = fs.existsSync(indexHtmlPath)
      ? fs.readFileSync(indexHtmlPath, 'utf-8')
      : '';

    // Immutable browser caching for hashed Vite assets
    app.use(
      '/assets',
      express.static(path.join(distDir, 'assets'), {
        maxAge: '1y',
        immutable: true,
      }),
    );

    // Static assets (hero images, manifest, generated images)
    app.use(
      express.static(distDir, {
        maxAge: '1d',
        index: false,
      }),
    );

    // SPA fallback with dynamic Open Graph meta tags for /:slug store URLs
    app.get('*', (req, res) => {
      if (!baseIndexHtml) {
        res.status(404).send('Build not found. Run npm run build.');
        return;
      }
      const segments = req.path.split('/').filter(Boolean);
      const knownRoutes = new Set([
        'explorar',
        'login',
        'register',
        'vendedor',
        'dashboard',
        'admin',
        'privacidad',
      ]);

      let html = baseIndexHtml;
      if (segments.length === 1 && !knownRoutes.has(segments[0])) {
        const matchedStore = store.data.stores.find(
          (s) => s.slug.toLowerCase() === segments[0].toLowerCase() && store.isStoreLicensedAndActive(s),
        );
        if (matchedStore) {
          html = injectStoreOpenGraph(html, matchedStore);
        }
      }

      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      res.send(html);
    });
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Mercado Cuba] Server listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'production' : 'development'})`);
  });

  const shutdown = (signal: string) => {
    console.log(`[Mercado Cuba] Received ${signal}, shutting down gracefully...`);
    server.close(() => {
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 5000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('[Mercado Cuba] Fatal startup error:', err);
  process.exit(1);
});
