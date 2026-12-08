import { readFile, stat } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import { extname, join, resolve } from 'node:path';

const DIST_DIR = resolve(import.meta.dirname, '../../dist');
const PORT = 4179;
const HOST = '127.0.0.1';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
};

async function serveStaticFile(urlPath: string): Promise<{ status: number; type: string; body: Buffer }> {
  const cleanPath = urlPath.split('?')[0] ?? '/';
  const relative = cleanPath === '/' ? 'index.html' : cleanPath.replace(/^\/+/, '');
  const candidate = resolve(DIST_DIR, relative);

  if (candidate.startsWith(DIST_DIR)) {
    try {
      const info = await stat(candidate);
      if (info.isFile()) {
        const body = await readFile(candidate);
        const type = MIME_TYPES[extname(candidate).toLowerCase()] ?? 'application/octet-stream';
        return { status: 200, type, body };
      }
    } catch {
      // Fall back to index.html for SPA routes
    }
  }

  const indexBody = await readFile(join(DIST_DIR, 'index.html'));
  return { status: 200, type: MIME_TYPES['.html']!, body: indexBody };
}

export default async function globalSetup(): Promise<() => Promise<void>> {
  const server: Server = createServer((req, res) => {
    void (async () => {
      try {
        const result = await serveStaticFile(req.url ?? '/');
        res.writeHead(result.status, { 'Content-Type': result.type });
        res.end(result.body);
      } catch {
        res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Internal Server Error');
      }
    })();
  });

  await new Promise<void>((resolveListen, rejectListen) => {
    server.once('error', rejectListen);
    server.listen(PORT, HOST, () => {
      server.removeListener('error', rejectListen);
      resolveListen();
    });
  });

  return async () => {
    server.closeAllConnections();
    await new Promise<void>((resolveClose) => {
      server.close(() => resolveClose());
    });
  };
}
