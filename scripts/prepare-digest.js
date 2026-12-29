#!/usr/bin/env node
// Gathers everything the model needs for one digest and prints it as JSON:
// the user's settings, new items from the four feeds, and the prompts.
//
// Feeds come from this folder (feed-*.json) by default. Setting "feedBaseUrl" in
// ~/.follow-payment-builders/config.json reads them from a web address instead.
//
// Items already shown in an earlier digest are left out. Their ids are kept in
// ~/.follow-payment-builders/seen.json.
//
// Usage: node prepare-digest.js [--preview]   (--preview does not mark items as seen)

import { readFile, mkdir } from 'fs/promises';
import { existsSync } from 'fs';
import { join } from 'path';
import { homedir } from 'os';
import { ROOT, fetchJSON, readJSON, writeJSON } from './lib.js';

const USER_DIR = join(homedir(), '.follow-payment-builders');
const CONFIG_PATH = join(USER_DIR, 'config.json');
const SEEN_PATH = join(USER_DIR, 'seen.json');
const SEEN_KEEP_DAYS = 30;
const FEEDS = ['x', 'repos', 'blogs', 'podcasts'];
const PROMPT_FILES = ['digest-intro.md', 'summarize-tweets.md', 'summarize-repos.md', 'summarize-blogs.md', 'summarize-podcast.md', 'translate.md'];

const preview = process.argv.includes('--preview');

async function loadFeed(name, base, errors) {
  try {
    if (base) return await fetchJSON(`${base.replace(/\/$/, '')}/feed-${name}.json`);
    const local = await readJSON(join(ROOT, `feed-${name}.json`));
    if (!local) errors.push(`feed-${name}.json not found. Run: node scripts/generate-feed.js`);
    return local;
  } catch (e) {
    errors.push(`Could not load feed-${name}.json: ${e.message}`);
    return null;
  }
}

async function main() {
  const errors = [];
  const config = { language: 'en', frequency: 'daily', feedBaseUrl: '', ...(await readJSON(CONFIG_PATH, {})) };

  const feeds = Object.fromEntries(
    await Promise.all(FEEDS.map(async (n) => [n, await loadFeed(n, config.feedBaseUrl, errors)]))
  );
  for (const n of FEEDS) for (const e of feeds[n]?.errors || []) errors.push(`${n} feed: ${e}`);

  // Drop items shown before. X posts are tracked one by one.
  const seen = await readJSON(SEEN_PATH, {});
  const isNew = (id) => !seen[id];
  const x = (feeds.x?.x || [])
    .map((b) => ({ ...b, tweets: b.tweets.filter((t) => isNew(`x:${t.id}`)) }))
    .filter((b) => b.tweets.length);
  const repos = (feeds.repos?.repos || [])
    .map((r) => ({ ...r, changes: r.changes.filter((c) => isNew(c.id)), releases: r.releases.filter((v) => isNew(v.id)) }))
    .filter((r) => r.changes.length || r.releases.length);
  const blogs = (feeds.blogs?.blogs || []).filter((b) => isNew(b.id));
  const podcasts = (feeds.podcasts?.podcasts || []).filter((p) => isNew(p.id));

  if (!preview) {
    const now = Date.now();
    const ids = [
      ...x.flatMap((b) => b.tweets.map((t) => `x:${t.id}`)),
      ...repos.flatMap((r) => [...r.changes, ...r.releases].map((c) => c.id)), ...blogs.map((b) => b.id), ...podcasts.map((p) => p.id)
    ];
    for (const id of ids) seen[id] = now;
    for (const [id, t] of Object.entries(seen)) if (now - t > SEEN_KEEP_DAYS * 86400000) delete seen[id];
    await mkdir(USER_DIR, { recursive: true });
    await writeJSON(SEEN_PATH, seen);
  }

  // Prompts: the user's own copy wins over the one shipped with the skill.
  const prompts = {};
  for (const f of PROMPT_FILES) {
    const key = f.replace('.md', '').replace(/-/g, '_');
    const userPath = join(USER_DIR, 'prompts', f);
    const path = existsSync(userPath) ? userPath : join(ROOT, 'prompts', f);
    try {
      prompts[key] = await readFile(path, 'utf-8');
    } catch {
      errors.push(`Could not load prompt ${f}`);
    }
  }

  const sources = await readJSON(join(ROOT, 'config', 'default-sources.json'), {});
  console.log(JSON.stringify({
    status: 'ok',
    generatedAt: new Date().toISOString(),
    config: { language: config.language, frequency: config.frequency },
    focus: sources.focus,
    x,
    repos,
    blogs,
    podcasts,
    stats: {
      xBuilders: x.length,
      totalTweets: x.reduce((s, b) => s + b.tweets.length, 0),
      xInboxFiles: feeds.x?.inboxFiles?.length || 0,
      activeRepos: repos.length,
      blogPosts: blogs.length,
      podcastEpisodes: podcasts.length,
      feedsGeneratedAt: Object.fromEntries(FEEDS.map((n) => [n, feeds[n]?.generatedAt || null]))
    },
    prompts,
    errors: errors.length ? errors : undefined
  }, null, 2));
}

main().catch((e) => {
  console.error(JSON.stringify({ status: 'error', message: e.message }));
  process.exit(1);
});
