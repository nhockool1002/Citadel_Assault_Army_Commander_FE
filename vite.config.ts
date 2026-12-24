import { defineConfig, loadEnv, type Plugin } from 'vite';
import { gatewayEnv, handleGateway } from './api/gc';

/**
 * In `npm run dev` and `npm run preview` there is no Vercel to run api/gc.ts, so the same gateway
 * is served here. It reads the GAMECONGTHANH_* variables from .env.local (never committed).
 */
function devGateway(mode: string): Plugin {
  const env = gatewayEnv(loadEnv(mode, process.cwd(), 'GAMECONGTHANH_'));
  const attach = (middlewares: import('vite').Connect.Server): void => void middlewares.use('/api/gc', (req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => {
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(key, value);
      const hasBody = req.method !== 'GET' && req.method !== 'HEAD' && chunks.length > 0;
      const request = new Request(`http://${req.headers.host ?? 'localhost'}/api/gc${req.url ?? ''}`, { method: req.method, headers, body: hasBody ? Buffer.concat(chunks) : undefined });
      void handleGateway(request, env).then(async (answer) => {
        res.statusCode = answer.status;
        answer.headers.forEach((value, key) => res.setHeader(key, value));
        res.end(await answer.text());
      });
    });
  });
  return { name: 'gamecongthanh-dev-gateway', configureServer(server) { attach(server.middlewares); }, configurePreviewServer(server) { attach(server.middlewares); } };
}

export default defineConfig(({ mode }) => ({
  base: './',
  build: { target: 'es2022' },
  plugins: [devGateway(mode)],
}));
