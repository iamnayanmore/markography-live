// Writes the search and sharing tags into every page, plus sitemap.xml, robots.txt,
// _redirects and _headers. No packages. Run it after editing site.config.json or any page:
//   node tools/seo.mjs
// Edit each page's <title> and description by hand. Only the part between the seo markers is replaced.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listPages, pathOf, unescape } from './pages.mjs';

const ROOT = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(ROOT, f), 'utf8');
const cfg = JSON.parse(read('site.config.json'));
const biz = cfg.business;
const site = cfg.url.replace(/\/+$/, '');
if (site && !/^https:\/\/[a-z0-9.-]+$/.test(site)) { console.error('"url" must look like https://www.example.com'); process.exit(1); }

const abs = (path) => site + path; // with no domain yet, links stay relative and the check fails on purpose
const attr = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const NOINDEX = ['/thank-you', '/404'];
const SHARE = { file: '/assets/share-card.jpg', alt: 'Markography Clicks, photographer in Kandivali, Mumbai. Pranay Dingankar filming with a camera on a gimbal.' };
const businessId = abs('/#business');

const business = {
  '@type': 'LocalBusiness',
  '@id': businessId,
  name: biz.name,
  url: abs('/'),
  logo: abs('/assets/logo-512.png'),
  image: abs(SHARE.file),
  telephone: biz.telephone,
  email: biz.email,
  address: { '@type': 'PostalAddress', streetAddress: biz.street, addressLocality: biz.city, addressRegion: biz.region, postalCode: biz.postalCode, addressCountry: biz.country }
};
// Facts that are still missing are left out, never guessed.
if (biz.latitude != null && biz.longitude != null) business.geo = { '@type': 'GeoCoordinates', latitude: biz.latitude, longitude: biz.longitude };
if (biz.daysOpen.length) business.openingHoursSpecification = { '@type': 'OpeningHoursSpecification', dayOfWeek: biz.daysOpen, opens: biz.opens, closes: biz.closes };
if (biz.googleBusinessProfile) business.hasMap = biz.googleBusinessProfile;
if (biz.socialLinks.length) business.sameAs = biz.socialLinks;

// The breadcrumb markup is read from the breadcrumb visitors see, so the two always match.
function crumbs(html, path) {
  const list = /<ol class="crumb">([\s\S]*?)<\/ol>/.exec(html);
  if (!list) return null;
  return [...list[1].matchAll(/<li[^>]*>(?:<a href="([^"]*)">)?([^<]*)/g)].map((m, i) => ({ '@type': 'ListItem', position: i + 1, name: unescape(m[2]), item: abs(m[1] || path) }));
}

function graphFor(path, html, title, description) {
  const graph = [business];
  const trail = crumbs(html, path);
  if (path === '/') graph.push({ '@type': 'WebSite', '@id': abs('/#website'), url: abs('/'), name: biz.name, ...(site && { alternateName: new URL(site).hostname.replace(/^www\./, '') }), inLanguage: 'en-IN', publisher: { '@id': businessId } });
  if (path === '/about') {
    graph.push({ '@type': 'ProfilePage', '@id': abs('/about#page'), url: abs(path), name: title, inLanguage: 'en-IN',
      mainEntity: { '@type': 'Person', '@id': abs('/about#pranay'), name: biz.photographer, jobTitle: 'Photographer', url: abs(path), worksFor: { '@id': businessId } } });
  }
  if (path.startsWith('/services/')) {
    graph.push({ '@type': 'Service', '@id': abs(path + '#service'), name: trail.at(-1).name, serviceType: trail.at(-1).name, description, url: abs(path), provider: { '@id': businessId }, areaServed: { '@type': 'City', name: 'Mumbai' } });
  }
  if (trail) graph.push({ '@type': 'BreadcrumbList', '@id': abs(path + '#breadcrumb'), itemListElement: trail });
  return graph;
}

const hash = (f) => createHash('sha256').update(readFileSync(join(ROOT, f))).digest('hex').slice(0, 8);
const lastModified = (file) => {
  const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  const now = new Date();
  const today = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  try { return git('status', '--porcelain', '--', file) ? today : git('log', '-1', '--format=%cs', '--', file) || today; } catch { return today; }
};

const entries = [];
for (const file of listPages(ROOT)) {
  const path = pathOf(file);
  const before = read(file);
  let html = before.replace(/<!-- seo:start[\s\S]*?<!-- seo:end -->\n/, '');
  const title = unescape(/<title>([^<]*)<\/title>/.exec(html)?.[1] || '');
  const description = unescape(/<meta name="description" content="([^"]*)"/.exec(html)?.[1] || '');
  const out = ['<!-- seo:start: written by tools/seo.mjs, do not edit by hand -->'];
  if (NOINDEX.includes(path)) out.push('<meta name="robots" content="noindex">');
  else {
    out.push('<meta name="robots" content="max-image-preview:large">', `<link rel="canonical" href="${abs(path)}">`);
  }
  out.push(
    `<meta property="og:type" content="website">`, `<meta property="og:site_name" content="${attr(biz.name)}">`, `<meta property="og:locale" content="en_IN">`,
    `<meta property="og:title" content="${attr(title)}">`, `<meta property="og:description" content="${attr(description)}">`, `<meta property="og:url" content="${abs(path)}">`,
    `<meta property="og:image" content="${abs(SHARE.file)}">`, `<meta property="og:image:width" content="1200">`, `<meta property="og:image:height" content="630">`, `<meta property="og:image:alt" content="${attr(SHARE.alt)}">`,
    `<meta name="twitter:card" content="summary_large_image">`, `<meta name="twitter:title" content="${attr(title)}">`, `<meta name="twitter:description" content="${attr(description)}">`, `<meta name="twitter:image" content="${abs(SHARE.file)}">`, `<meta name="twitter:image:alt" content="${attr(SHARE.alt)}">`
  );
  if (path === '/' && cfg.googleVerification) out.push(`<meta name="google-site-verification" content="${attr(cfg.googleVerification)}">`);
  if (path === '/' && cfg.bingVerification) out.push(`<meta name="msvalidate.01" content="${attr(cfg.bingVerification)}">`);
  if (cfg.ga4Id) {
    out.push(`<script async src="https://www.googletagmanager.com/gtag/js?id=${attr(cfg.ga4Id)}"></script>`,
      `<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config',${JSON.stringify(cfg.ga4Id)});</script>`);
  }
  if (!NOINDEX.includes(path)) {
    const ld = { '@context': 'https://schema.org', '@graph': graphFor(path, html, title, description) };
    out.push(`<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`);
  }
  out.push('<!-- seo:end -->');
  // ?v= changes only when the file changes, so css and js can be cached for a year.
  html = html.replace(/((?:href|src)="\/((?:css|js)\/[^"?]+))(?:\?v=\w+)?"/g, (_, start, f) => `${start}?v=${hash(f)}"`);
  html = html.replace('</head>', () => out.join('\n') + '\n</head>');
  if (html !== before) writeFileSync(join(ROOT, file), html);

  if (!NOINDEX.includes(path)) {
    const main = /<main[\s\S]*<\/main>/.exec(html)[0];
    const images = [...new Set([...main.matchAll(/<img [^>]*src="(\/assets\/photos\/[^"]+)"[^>]*alt="[^"]+"/g)].map((m) => m[1]))];
    entries.push({ path, file, images });
  }
}

if (site) {
  entries.sort((a, b) => a.path.localeCompare(b.path));
  writeFileSync(join(ROOT, 'sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n' +
    entries.map((e) => `<url><loc>${abs(e.path)}</loc><lastmod>${lastModified(e.file)}</lastmod>\n${e.images.map((i) => `  <image:image><image:loc>${abs(i)}</image:loc></image:image>\n`).join('')}</url>\n`).join('') + '</urlset>\n');
} else if (existsSync(join(ROOT, 'sitemap.xml'))) rmSync(join(ROOT, 'sitemap.xml'));
writeFileSync(join(ROOT, 'robots.txt'), 'User-agent: *\nAllow: /\n' + (site ? `\nSitemap: ${abs('/sitemap.xml')}\n` : ''));

// vercel.json holds the redirects and cache rules. Netlify and Cloudflare Pages read the same rules from these two files.
const host = JSON.parse(read('vercel.json'));
// Every page is listed by name. Vercel's own "cleanUrls" setting is off because it strips .html first,
// which sends an old address such as /About.html to /About (a 404) before our redirect is read.
const named = listPages(ROOT).filter((f) => !['index.html', '404.html'].includes(f));
host.rewrites = named.map((f) => ({ source: pathOf(f), destination: '/' + f }));
host.redirects = host.redirects.filter((r) => r.source !== r.destination + '.html').concat(named.map((f) => ({ source: '/' + f, destination: pathOf(f), permanent: true })));
writeFileSync(join(ROOT, 'vercel.json'), JSON.stringify(host, null, 2) + '\n');
writeFileSync(join(ROOT, '_redirects'), host.redirects.map((r) => `${r.source} ${r.destination} 301`).join('\n') + '\n');
writeFileSync(join(ROOT, '_headers'), host.headers.map((h) => `${h.source.replace('(.*)', '*')}\n${h.headers.map((x) => `  ${x.key}: ${x.value}`).join('\n')}`).join('\n') + '\n');

console.log(`${entries.length} indexable pages written.` + (site ? '' : ' No domain in site.config.json yet, so there is no sitemap and canonical links are incomplete.'));
