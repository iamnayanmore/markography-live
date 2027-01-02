// Shared by the tools and tests: which pages exist, and the public address of each.
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

export const listPages = (root) => ['', 'services', 'work'].flatMap((dir) =>
  readdirSync(join(root, dir)).filter((f) => f.endsWith('.html')).map((f) => (dir ? dir + '/' : '') + f)).sort();
export const pathOf = (file) => (file === 'index.html' ? '/' : '/' + file.replace(/\.html$/, ''));
export const unescape = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
