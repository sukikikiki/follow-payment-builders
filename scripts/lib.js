// Shared helpers: HTTP with timeouts, light RSS parsing, HTML-to-text.
// No dependencies: Node 20+ ships fetch.

import { readFile, writeFile } from 'fs/promises';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

const UA = 'follow-payment-builders/1.0 (+https://github.com)';

export async function fetchText(url, { timeoutMs = 15000, headers = {} } = {}) {
  const res = await fetch(url, {
    signal: AbortSignal.timeout(timeoutMs),
    headers: { 'user-agent': UA, ...headers },
    redirect: 'follow'
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.text();
}

export async function fetchJSON(url, opts) {
  return JSON.parse(await fetchText(url, opts));
}

// Run async fn over items with limited concurrency.
export async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return out;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“' };

export function decodeEntities(s = '') {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

export function stripCdata(s = '') {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

export function htmlToText(html = '') {
  return decodeEntities(
    stripCdata(html)
      .replace(/<(script|style|noscript|svg|nav|footer|header)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<\/(p|div|h[1-6]|li|br|tr|blockquote)>|<br\s*\/?>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

export function truncate(s, max) {
  if (!s || s.length <= max) return s;
  return s.slice(0, max) + '\n[truncated]';
}

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? stripCdata(m[1]).trim() : '';
}

function attr(block, tagName, attrName) {
  const m = block.match(new RegExp(`<${tagName}\\b[^>]*\\b${attrName}="([^"]*)"`, 'i'));
  return m ? decodeEntities(m[1]) : '';
}

// Parse RSS 2.0 or Atom into a flat list of items.
export function parseFeed(xml) {
  const isAtom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
  const parts = xml.split(isAtom ? /<entry[\s>]/i : /<item[\s>]/i).slice(1);
  return parts.map((raw) => {
    const block = raw.split(isAtom ? /<\/entry>/i : /<\/item>/i)[0];
    const link = isAtom
      ? attr(block.replace(/<link[^>]*rel="(?!alternate)[^"]*"[^>]*>/gi, ''), 'link', 'href')
      : tag(block, 'link') || attr(block, 'enclosure', 'url');
    const date = tag(block, 'pubDate') || tag(block, 'published') || tag(block, 'updated') || tag(block, 'dc:date');
    const transcripts = [...block.matchAll(/<podcast:transcript\b[^>]*>/gi)].map((m) => ({
      url: decodeEntities((m[0].match(/url="([^"]+)"/) || [])[1] || ''),
      type: (m[0].match(/type="([^"]+)"/) || [])[1] || ''
    }));
    return {
      title: decodeEntities(tag(block, 'title')),
      link: decodeEntities(link),
      guid: tag(block, 'guid') || tag(block, 'id') || link,
      publishedAt: date ? new Date(decodeEntities(date)).toISOString() : null,
      author: decodeEntities(tag(block, 'dc:creator') || tag(block, 'author').replace(/<[^>]+>/g, ' ').trim()),
      contentHtml: tag(block, 'content:encoded') || tag(block, 'content') || '',
      summaryHtml: tag(block, 'description') || tag(block, 'summary') || tag(block, 'itunes:summary') || '',
      transcripts
    };
  });
}

export function withinHours(iso, hours, now = Date.now()) {
  if (!iso) return false;
  const t = Date.parse(iso);
  return !Number.isNaN(t) && now - t <= hours * 3600 * 1000 && t <= now + 3600 * 1000;
}

export async function readJSON(path, fallback = null) {
  try {
    return JSON.parse(await readFile(path, 'utf-8'));
  } catch {
    return fallback;
  }
}

export async function writeJSON(path, data) {
  await writeFile(path, JSON.stringify(data, null, 2) + '\n');
}

export async function loadSources() {
  return JSON.parse(await readFile(join(ROOT, 'config', 'default-sources.json'), 'utf-8'));
}
