// serve.ts — a pocket static server for playing locally:
//   node serve.ts [port]
// then visit the printed address. Node standard library only; the game
// itself is plain files under game/ with no build step.
import { createServer } from 'node:http';
import { createReadStream, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const webRoot = resolve(join(fileURLToPath(new URL('.', import.meta.url)), 'game'));
const listenPort = Number(process.argv[2] ?? 8080);

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer((req, res) => {
  let wanted: string;
  try {
    wanted = decodeURIComponent(new URL(req.url ?? '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400).end('bad request');
    return;
  }
  if (wanted.endsWith('/')) wanted += 'index.html';
  const target = resolve(join(webRoot, normalize(wanted)));
  if (target !== webRoot && !target.startsWith(webRoot + sep)) {
    res.writeHead(403).end('forbidden');
    return;
  }
  try {
    const info = statSync(target);
    if (!info.isFile()) throw new Error('not a file');
    res.writeHead(200, {
      'content-type': CONTENT_TYPES[extname(target).toLowerCase()] ?? 'application/octet-stream',
      'content-length': info.size,
      'cache-control': 'no-store',
    });
    createReadStream(target).pipe(res);
  } catch {
    res.writeHead(404).end('not found');
  }
});

server.listen(listenPort, '127.0.0.1', () => {
  console.log(`DRIFTLINE GP serving at http://localhost:${listenPort}`);
});
