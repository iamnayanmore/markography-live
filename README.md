# markography-live

Website for Markography Clicks. Plain HTML, CSS and JavaScript, with no packages to install (the tools need Node 22 or newer).

- **Preview:** `node tools/serve.mjs`, then open http://localhost:3000
- **After editing a page or `site.config.json`:** `node tools/seo.mjs` (rewrites the search and sharing tags, sitemap and robots.txt)
- **Before going live:** `node tests/check-seo.mjs` and `node tests/check-width.mjs`

`site.config.json` holds the domain, opening days, map coordinates, social links, GA4 ID and the Google and Bing verification codes. Empty values are left out of the site.
