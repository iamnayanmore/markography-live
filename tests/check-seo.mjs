// Fails if a page is not ready for search engines. No packages.
//   node tests/check-seo.mjs
// The host runs this before every deploy, so unfinished [square bracket] text cannot go live.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listPages, pathOf, unescape } from '../tools/pages.mjs';

const ROOT = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(ROOT, 'site.config.json'), 'utf8'));
const site = cfg.url.replace(/\/+$/, '');
const problems = [];
const pages = listPages(ROOT).map((file) => ({ file, path: pathOf(file), html: readFileSync(join(ROOT, file), 'utf8') }));
const byPath = new Map(pages.map((p) => [p.path, p]));
const seen = { title: new Map(), description: new Map() };
const linked = new Set(['/']);

if (!site) problems.push('site.config.json: "url" is empty. Add the live domain, then run node tools/seo.mjs');

for (const p of pages) {
  const bad = (m) => problems.push(`${p.file}: ${m}`);
  const head = p.html.split('</head>')[0];
  const body = p.html.split('</head>')[1].replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '');
  const noindex = /<meta name="robots" content="[^"]*noindex/.test(head);
  if (noindex !== ['/thank-you', '/404'].includes(p.path)) bad(noindex ? 'has noindex but should be found by Google' : 'should have noindex');

  for (const [kind, re] of [['title', /<title>([^<]+)<\/title>/g], ['description', /<meta name="description" content="([^"]+)"/g]]) {
    const all = [...head.matchAll(re)];
    if (all.length !== 1) { bad(`needs exactly one ${kind}, found ${all.length}`); continue; }
    const twin = seen[kind].get(all[0][1]);
    if (twin) bad(`same ${kind} as ${twin}`);
    seen[kind].set(all[0][1], p.file);
  }
  if (!noindex) {
    const canonical = [...head.matchAll(/<link rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);
    if (canonical.length !== 1 || (site && canonical[0] !== site + p.path)) bad(`canonical should be ${site + p.path}, found ${canonical.join(', ') || 'none'}`);
    if (!/application\/ld\+json/.test(head)) bad('no JSON-LD');
  }

  const headings = [...body.matchAll(/<h([1-6])\b/g)].map((m) => +m[1]);
  const h1 = headings.filter((n) => n === 1).length;
  if (h1 !== 1) bad(`needs exactly one H1, found ${h1}`);
  headings.forEach((n, i) => { if (i && n > headings[i - 1] + 1) bad(`heading jumps from H${headings[i - 1]} to H${n}`); });

  for (const m of head.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { JSON.parse(m[1]); } catch (e) { bad('JSON-LD is broken: ' + e.message); }
  }
  for (const m of body.matchAll(/<img\b[^>]*>/g)) if (!/\salt="/.test(m[0])) bad('image without alt: ' + m[0].slice(0, 80));

  const text = unescape(body.replace(/<[^>]+>/g, ' ')) + ' ' + [...p.html.matchAll(/(?:alt|aria-label|content)="([^"]*)"/g)].map((m) => m[1]).join(' ');
  for (const m of new Set([...text.matchAll(/\[[^\[\]]+\]/g)].map((x) => x[0].replace(/\s+/g, ' ')))) bad('unfinished text ' + m);
  if (/class="(?:dev-note|ph-note)"/.test(body)) bad('still shows a designer’s note to visitors');
  const empty = body.match(/<a href="#"[^>]*>/g);
  if (empty) bad(`${empty.length} links go nowhere: ${empty.map((a) => /aria-label="([^"]*)"/.exec(a)?.[1]).join(', ')}`);

  for (const m of body.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)) {
    const href = unescape(m[1]);
    if (!/^[/#]/.test(href)) { if (!/^(https:|mailto:|tel:)/.test(href)) bad('link should start with /: ' + href); continue; }
    if (href === '#') continue;
    const [path, id] = href.split('#');
    const target = path ? byPath.get(path) : p;
    if (!target) { bad('broken link ' + href); continue; }
    if (id && !target.html.includes(`id="${id}"`)) bad('link to a missing section ' + href);
    if (target !== p) linked.add(target.path);
  }
  for (const m of p.html.matchAll(/(?:src|srcset|href)="(\/(?:assets|css|js|fonts|favicon|apple|site\.web)[^"]*)"/g)) {
    for (const part of m[1].split(', ')) { const f = part.split(' ')[0].split('?')[0]; if (!existsSync(join(ROOT, f))) bad('missing file ' + f); }
  }
}
for (const p of pages) if (!['/404', '/thank-you'].includes(p.path) && !linked.has(p.path)) problems.push(`${p.file}: no page links to it`);

if (site) {
  const map = existsSync(join(ROOT, 'sitemap.xml')) ? readFileSync(join(ROOT, 'sitemap.xml'), 'utf8') : '';
  const listed = [...map.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]).sort().join();
  const expected = pages.filter((p) => !['/thank-you', '/404'].includes(p.path)).map((p) => site + p.path).sort().join();
  if (listed !== expected) problems.push('sitemap.xml is out of date. Run node tools/seo.mjs');
}

problems.forEach((p) => console.error('FAIL ' + p));
console.log(`${pages.length} pages checked, ${problems.length} problems`);
process.exit(problems.length ? 1 : 0);
