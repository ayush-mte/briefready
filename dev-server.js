// Local run only: serves public/ and the API route. Vercel does not use this file.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import handler from './api/analyse.js';

const ROOT = join(import.meta.dirname, 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

export const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  if (path === '/api/analyse') {
    let body = '';
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 100_000) break;
    }
    try { req.body = JSON.parse(body); } catch { req.body = undefined; }
    return handler(req, res);
  }
  const file = join(ROOT, normalize(path === '/' ? 'index.html' : path));
  try {
    const content = await readFile(file);
    res.setHeader('content-type', `${TYPES[extname(file)] || 'application/octet-stream'}; charset=utf-8`);
    res.end(content);
  } catch {
    res.statusCode = 404;
    res.end('Not found');
  }
});

if (import.meta.filename === process.argv[1]) {
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, () => console.log(`http://localhost:${port}`));
}
