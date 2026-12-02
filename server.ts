import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  loadManualPdfBase64,
  processGenerateTone,
  processModelTone,
} from './api/_shared/aiToneService';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  // Preload official PDF manuals into memory on startup
  loadManualPdfBase64('gp5');
  loadManualPdfBase64('pocket_master');

  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/ai/generate-tone', async (req: Request, res: Response) => {
    const result = await processGenerateTone(req.body);
    res.status(result.status).json(result.body);
  });

  app.post('/api/ai/model-tone', async (req: Request, res: Response) => {
    const result = await processModelTone(req.body);
    res.status(result.status).json(result.body);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `GP-5 & Pocket Master Assistant running at http://localhost:${PORT}`
    );
  });
}

startServer();
