// Shows the site locally the way a real host does: clean addresses, redirects, a real 404 and compression.
//   node tools/serve.mjs        then open http://localhost:3000
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

export function start(root, port = 0) {
  const rules = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8'));
  const isFile = (f) => existsSync(f) && statSync(f).isFile();
  const server = createServer((req, res) => {
    const [raw, query] = req.url.split('?');
    let path;
    try { path = decodeURIComponent(raw); } catch { path = '/404'; }
    const redirect = (to) => { res.writeHead(308, { location: to + (query ? '?' + query : '') }); res.end(); };
    const rule = rules.redirects.find((r) => r.source === path);
    if (rule) return redirect(rule.destination);
    if (path.length > 1 && path.endsWith('/')) return redirect('/' + path.replace(/^\/+|\/+$/g, ''));
    if (path.endsWith('.html')) return redirect(path.slice(0, -5));
    const safe = normalize(path).replace(/^(\.\.[/\\])+/, '');
    let file = [path === '/' ? 'index.html' : safe, safe + '.html'].map((f) => join(root, f)).find(isFile);
    const status = file ? 200 : 404;
    file ||= join(root, '404.html');
    const type = extname(file);
    const headers = { 'content-type': TYPES[type] || 'application/octet-stream', 'cache-control': 'public, max-age=0, must-revalidate' };
    for (const h of rules.headers) if (new RegExp('^' + h.source + '$').test(path)) for (const x of h.headers) headers[x.key.toLowerCase()] = x.value;
    let body = readFileSync(file);
    if (/\.(html|css|js|json|svg|xml|txt|webmanifest)$/.test(type)) {
      const accepts = req.headers['accept-encoding'] || '';
      if (accepts.includes('br')) { body = brotliCompressSync(body, { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }); headers['content-encoding'] = 'br'; }
      else if (accepts.includes('gzip')) { body = gzipSync(body); headers['content-encoding'] = 'gzip'; }
      headers.vary = 'accept-encoding';
    }
    res.writeHead(status, headers);
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  return new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}` })); });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = process.argv[3] || join(dirname(fileURLToPath(import.meta.url)), '..');
  const { url } = await start(root, Number(process.argv[2]) || 3000);
  console.log('Open ' + url.replace('127.0.0.1', 'localhost'));
}
