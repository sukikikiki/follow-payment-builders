#!/usr/bin/env node
// Turns Grok's answers in inbox/ into feed-x.json, checking every post against X.
//
// Grok can misquote or invent posts, so nothing it sends is trusted as-is:
//   1. Each post link is looked up through X's public oEmbed endpoint
//      (publish.twitter.com, no key needed). Links that don't resolve are dropped.
//   2. The author is the one X returns, not the one Grok claimed, and must be
//      on the source list. Otherwise the post is dropped.
//   3. The post text is replaced with the text X returns. Grok's text is never used.
//   4. The post date is read from the post ID itself, not from Grok.
//
// Inbox files: inbox/x-YYYY-MM-DD.json (or .md / .txt). Any of these work:
//   - Grok's JSON array: [{"handle": "...", "url": "https://x.com/.../status/...", "text": "..."}]
//   - the same JSON wrapped in ```json fences or surrounded by other text
//   - just a list of post links, one per line
//
// Usage: node import-x.js   (also run as part of generate-feed.js)

import { readdir, readFile } from 'fs/promises';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { ROOT, fetchJSON, mapLimit, htmlToText, withinHours, writeJSON, loadSources } from './lib.js';

const INBOX = join(ROOT, 'inbox');
const STATUS_RE = /(?:https?:\/\/)?(?:www\.|mobile\.)?(?:x|twitter)\.com\/([A-Za-z0-9_]{1,15})\/status(?:es)?\/(\d{5,25})/g;
const INBOX_FILE_DAYS = 4;

// X post IDs encode their creation time.
export function dateFromId(id) {
  const ms = Number((BigInt(id) >> 22n) + 1288834974657n);
  return new Date(ms).toISOString();
}

function fileDate(name) {
  const m = name.match(/(\d{4}-\d{2}-\d{2})/);
  return m ? Date.parse(m[1]) : NaN;
}

// Pull post links out of whatever Grok produced: JSON, fenced JSON, or plain text.
export function extractPosts(raw) {
  const found = new Map();
  for (const m of raw.matchAll(STATUS_RE)) {
    const [, handle, id] = m;
    if (!found.has(id)) found.set(id, { id, claimedHandle: handle });
  }
  return [...found.values()];
}

async function verify(post) {
  const url = `https://x.com/${post.claimedHandle}/status/${post.id}`;
  try {
    const o = await fetchJSON(
      `https://publish.twitter.com/oembed?omit_script=1&dnt=1&url=${encodeURIComponent(url)}`,
      { timeoutMs: 12000 }
    );
    const author = (o.author_url || '').split('/').pop();
    const text = htmlToText(o.html.match(/<p[^>]*>([\s\S]*?)<\/p>/)?.[1] || '')
      .replace(/\s*pic\.twitter\.com\/\S+/g, '')
      .trim();
    return { ok: true, author, authorName: o.author_name, text, url: `https://x.com/${author}/status/${post.id}` };
  } catch (e) {
    return { ok: false, reason: /404/.test(e.message) ? 'post not found on X' : e.message };
  }
}

export async function buildXFeed(sources) {
  const errors = [];
  const hours = sources.lookbackHours.x;
  const accounts = new Map(sources.x_accounts.map((a) => [a.handle.toLowerCase(), a]));

  let files = [];
  try {
    files = (await readdir(INBOX)).filter((f) => /\.(json|md|txt)$/i.test(f) && !/^readme/i.test(f));
  } catch {
    /* no inbox yet */
  }
  const recent = files.filter((f) => {
    const d = fileDate(f);
    return !Number.isNaN(d) && Date.now() - d <= INBOX_FILE_DAYS * 86400000;
  });

  const candidates = new Map();
  for (const f of recent) {
    for (const p of extractPosts(await readFile(join(INBOX, f), 'utf-8'))) {
      if (!candidates.has(p.id)) candidates.set(p.id, { ...p, file: f });
    }
  }

  const dropped = { notFound: 0, notOnList: 0, tooOld: 0 };
  const checked = await mapLimit([...candidates.values()], 4, async (p) => ({ p, v: await verify(p) }));
  const byHandle = new Map();

  for (const { p, v } of checked) {
    if (!v.ok) {
      dropped.notFound++;
      errors.push(`${p.file}: dropped ${p.claimedHandle}/${p.id}: ${v.reason}`);
      continue;
    }
    if (v.author.toLowerCase() !== p.claimedHandle.toLowerCase()) {
      // The post is real but Grok named the wrong author. Trust X.
      errors.push(`${p.file}: ${p.id}: Grok said ${p.claimedHandle}, X says ${v.author}; using ${v.author}`);
    }
    const acct = accounts.get(v.author.toLowerCase());
    if (!acct) {
      dropped.notOnList++;
      errors.push(`${p.file}: dropped ${v.author}/${p.id}: not on the source list`);
      continue;
    }
    const createdAt = dateFromId(p.id);
    if (!withinHours(createdAt, hours)) {
      dropped.tooOld++;
      continue;
    }
    if (!byHandle.has(acct.handle)) {
      byHandle.set(acct.handle, { source: 'x', name: acct.name, handle: acct.handle, bio: acct.role, tweets: [] });
    }
    byHandle.get(acct.handle).tweets.push({ id: p.id, text: v.text, createdAt, url: v.url, verified: true });
  }

  const x = [...byHandle.values()].map((b) => ({
    ...b,
    tweets: b.tweets.sort((a, c) => c.createdAt.localeCompare(a.createdAt))
  }));
  return {
    generatedAt: new Date().toISOString(),
    lookbackHours: hours,
    inboxFiles: recent,
    x,
    stats: {
      xBuilders: x.length,
      totalTweets: x.reduce((s, b) => s + b.tweets.length, 0),
      linksInInbox: candidates.size,
      dropped
    },
    errors
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const feed = await buildXFeed(await loadSources());
  await writeJSON(join(ROOT, 'feed-x.json'), feed);
  console.error(`feed-x.json: ${JSON.stringify(feed.stats)}`);
  for (const e of feed.errors) console.error(`  - ${e}`);
}
