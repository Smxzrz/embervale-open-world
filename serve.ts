// Embervale — tiny local preview server.
//
// Serves the game/ folder over HTTP so the canvas build can be opened in a
// browser without file:// module restrictions. No caching, no directory
// listing, and nothing outside game/ is reachable.

import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, 'game');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
};

function parsePort(argv: string[]): number {
  const flag = argv.indexOf('--port');
  if (flag === -1) return 8080;
  const value = Number(argv[flag + 1]);
  if (!Number.isInteger(value) || value < 0 || value > 65535) {
    throw new Error(`--port expects a port number, got ${JSON.stringify(argv[flag + 1])}`);
  }
  return value;
}

// Turn a request path into a file inside game/, or null if it tries to
// escape (../, encoded variants, absolute paths, NUL bytes, ...).
function safePath(urlPath: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;
  const rel = decoded === '/' ? 'index.html' : decoded.replace(/^\/+/, '');
  const full = resolve(join(root, rel));
  if (full !== root && !full.startsWith(root + sep)) return null;
  return full;
}

const server = createServer(async (req, res) => {
  const send = (status: number, body: string | Buffer, type = 'text/plain; charset=utf-8') => {
    res.writeHead(status, {
      'Content-Type': type,
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
  };

  try {
    // Reject dot-dot segments on the raw path first: URL parsing would
    // silently normalise them away, hiding the escape attempt entirely.
    const rawPath = (req.url || '/').split('?')[0];
    if (/(^|\/)(\.\.|%2e%2e)(\/|$)/i.test(rawPath)) return send(403, 'forbidden\n');
    const { pathname } = new URL(req.url || '/', 'http://localhost');
    const file = safePath(pathname);
    if (!file) return send(403, 'forbidden\n');

    const info = await stat(file).catch(() => null);
    if (!info || !info.isFile()) return send(404, 'not found\n');

    const body = await readFile(file);
    send(200, body, MIME[extname(file).toLowerCase()] || 'application/octet-stream');
  } catch (err) {
    console.error('serve error:', err);
    if (!res.headersSent) send(500, 'internal error\n');
  }
});

const port = parsePort(process.argv.slice(2));
server.listen(port, () => {
  console.log(`Embervale preview serving game/ at http://localhost:${port}/`);
});
