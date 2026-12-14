import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { ENV, PATHS } from './config/env.ts';
import { errorHandler } from './middleware/errorHandler.ts';
import apiRouter from './routes/apiRoutes.ts';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  // Backend API Routes
  app.use('/api', apiRouter);

  // Frontend Vite Dev Middleware or Production Static Bundle
  if (!ENV.IS_PRODUCTION) {
    const vite = await createViteServer({
      configFile: PATHS.viteConfigPath,
      root: PATHS.frontendDir,
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(PATHS.distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(PATHS.distDir, 'index.html'));
    });
  }

  app.use(errorHandler);

  app.listen(ENV.PORT, '0.0.0.0', () => {
    console.log(`CapAndTrace server listening on http://0.0.0.0:${ENV.PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
