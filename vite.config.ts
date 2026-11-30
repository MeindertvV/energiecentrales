import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import fs from 'node:fs';
import path from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';

function plantLayoutsPersistencePlugin(): Plugin {
  const layoutsFile = path.resolve(process.cwd(), 'data', 'custom-layouts.json');

  const ensureFile = () => {
    const dir = path.dirname(layoutsFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    if (!fs.existsSync(layoutsFile)) {
      fs.writeFileSync(layoutsFile, JSON.stringify({}, null, 2), 'utf-8');
    }
  };

  const readLayouts = (): Record<string, unknown> => {
    ensureFile();
    try {
      const raw = fs.readFileSync(layoutsFile, 'utf-8');
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  };

  const writeLayouts = (data: Record<string, unknown>) => {
    ensureFile();
    const tmpFile = `${layoutsFile}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tmpFile, layoutsFile);
  };

  const handleApi = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    const url = req.url || '';
    if (!url.startsWith('/api/layouts')) {
      next();
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (req.method === 'GET' && (url === '/api/layouts' || url === '/api/layouts/')) {
      res.statusCode = 200;
      res.end(JSON.stringify(readLayouts()));
      return;
    }

    const match = url.match(/^\/api\/layouts\/([^/?#]+)/);
    if (!match) {
      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'Not found' }));
      return;
    }

    const plantId = decodeURIComponent(match[1]);

    if (req.method === 'PUT') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        try {
          const payload = JSON.parse(body);
          const all = readLayouts();
          all[plantId] = {
            ...payload,
            updatedAt: new Date().toISOString(),
          };
          writeLayouts(all);
          res.statusCode = 200;
          res.end(JSON.stringify({ ok: true, plantId }));
        } catch (err) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: 'Invalid JSON payload', details: String(err) }));
        }
      });
      return;
    }

    if (req.method === 'DELETE') {
      const all = readLayouts();
      delete all[plantId];
      writeLayouts(all);
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: true, plantId }));
      return;
    }

    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Method not allowed' }));
  };

  return {
    name: 'plant-layouts-persistence',
    configureServer(server) {
      server.middlewares.use(handleApi);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handleApi);
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), plantLayoutsPersistencePlugin()],
  server: {
    port: 5173,
    host: true,
  },
});
