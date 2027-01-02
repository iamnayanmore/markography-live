// Fails if any page is wider than the screen. Needs Node 22+ and Google Chrome, no packages.
//   node tests/check-width.mjs
// Set CHROME=/path/to/chrome if Chrome is not in the usual place.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listPages, pathOf } from '../tools/pages.mjs';
import { start } from '../tools/serve.mjs';

const ROOT = process.argv[2] || join(dirname(fileURLToPath(import.meta.url)), '..');
const SIZES = [[320, 568], [360, 740], [390, 844], [430, 932], [768, 1024], [844, 390], [1024, 768], [1280, 800], [1440, 900]];
const CHROME = [
  process.env.CHROME,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
].find((p) => p && existsSync(p));
if (!CHROME) { console.error('Chrome not found. Set CHROME=/path/to/chrome'); process.exit(2); }

const profile = mkdtempSync(join(tmpdir(), 'check-width-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + profile, '--no-first-run', '--force-prefers-reduced-motion', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const finish = (code) => {
  chrome.once('exit', () => { try { rmSync(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); } catch { /* a leftover temp folder must not change the result */ } process.exit(code); });
  chrome.kill();
};
setTimeout(() => { console.error('Gave up after 90 seconds'); finish(2); }, 90000).unref();

const wsUrl = await new Promise((resolve, reject) => {
  let log = '';
  chrome.stderr.on('data', (d) => { log += d; const m = /ws:\/\/\S+/.exec(log); if (m) resolve(m[0]); });
  chrome.once('exit', () => reject(new Error('Chrome did not start:\n' + log)));
});
const ws = new WebSocket(wsUrl);
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 0;
const waiting = new Map();
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  const w = waiting.get(m.id);
  if (!w) return;
  waiting.delete(m.id);
  if (m.error) w.reject(new Error(m.error.message)); else w.resolve(m.result);
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  waiting.set(++id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params, sessionId }));
});

// Runs in the page: real width, and the elements that cause it.
const measure = `(async () => {
  await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 3000))]);
  await new Promise((r) => setTimeout(r, 250));
  const screen = document.documentElement.clientWidth;
  const width = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
  const clipped = (e) => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) if (getComputedStyle(p).overflowX !== 'visible') return true; return false; };
  const wide = [...document.body.querySelectorAll('*')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.right > screen + 1 && !clipped(e); });
  const hidden = ['html', 'body', '.site', 'main'].filter((s) => { const e = document.querySelector(s); return e && !document.documentElement.classList.contains('is-locked') && ['hidden', 'clip'].includes(getComputedStyle(e).overflowX); });
  return { ready: document.readyState, screen, width, hidden, wide: wide.slice(0, 3).map((e) => e.tagName.toLowerCase() + '.' + (e.getAttribute('class') || '')) };
})()`;

const { url: base } = await start(ROOT);
const pages = listPages(ROOT);
const queue = [...pages];
const problems = [];
let checks = 0;

async function worker() {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const page = (method, params) => send(method, params, sessionId);
  await page('Page.enable');
  await page('Page.addScriptToEvaluateOnNewDocument', { source: "localStorage.setItem('markography-intro', '1')" });
  for (let file; (file = queue.shift());) {
    const url = base + pathOf(file);
    for (const [width, height] of SIZES) {
      const mobile = width < 1000;
      await page('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
      await page('Emulation.setTouchEmulationEnabled', { enabled: mobile });
      await page('Page.navigate', { url });
      for (let i = 0; i < 100; i++) {
        const { result } = await page('Runtime.evaluate', { expression: 'location.href + document.readyState' });
        if (result.value === url + 'complete' || result.value === url + 'interactive') break;
        await new Promise((r) => setTimeout(r, 50));
      }
      const { result } = await page('Runtime.evaluate', { expression: measure, awaitPromise: true, returnByValue: true });
      const r = result.value;
      checks++;
      if (!r) problems.push(`${file} at ${width}px: could not be measured`);
      else if (r.width > width) problems.push(`${file} at ${width}px: page is ${r.width}px wide  ${r.wide.join(', ')}`);
      else if (r.hidden.length) problems.push(`${file} at ${width}px: overflow-x is hidden on ${r.hidden.join(', ')}, which can mask a problem`);
    }
  }
}

try {
  await Promise.all([1, 2, 3, 4].map(worker));
} catch (e) { problems.push(String(e)); }
problems.forEach((p) => console.error('FAIL ' + p));
console.log(`${checks} checks on ${pages.length} pages, ${problems.length} problems`);
finish(problems.length || !checks ? 1 : 0);
