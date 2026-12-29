#!/usr/bin/env node
// Builds the central feeds that the digest reads:
//   feed-podcasts.json  podcast episodes with transcripts (from the RSS feeds)
//   feed-blogs.json     official blog and newsletter posts
//   feed-repos.json     protocol repo activity (merged changes, proposals, releases)
//   feed-x.json         X posts from inbox/ files, verified against X (see import-x.js)
//
// Usage: node generate-feed.js [--only podcasts,blogs,repos,x]
// Needs no keys. GITHUB_TOKEN raises the GitHub API rate limit if set.

import { join } from 'path';
import {
  ROOT, fetchText, fetchJSON, mapLimit, parseFeed, htmlToText, truncate,
  withinHours, writeJSON, loadSources
} from './lib.js';
import { buildXFeed } from './import-x.js';

const MAX_TRANSCRIPT = 60000;
const MAX_ARTICLE = 12000;
const MAX_EPISODES_PER_SHOW = 2;
const MAX_POSTS_PER_BLOG = 5;
const MAX_PRS_PER_REPO = 25;

const args = process.argv.slice(2);
const onlyArg = args.includes('--only') ? args[args.indexOf('--only') + 1] : '';
const only = new Set(onlyArg ? onlyArg.split(',') : ['podcasts', 'blogs', 'repos', 'x']);

// -- Podcasts ---------------------------------------------------------------

function transcriptToText(body, type) {
  if (/json/.test(type)) {
    try {
      const j = JSON.parse(body);
      const segs = j.segments || j;
      return segs.map((s) => (s.speaker ? `${s.speaker}: ` : '') + (s.body || s.text || '')).join(' ');
    } catch { /* fall through */ }
  }
  if (/vtt|srt/.test(type) || /^WEBVTT|-->/m.test(body)) {
    return body
      .split('\n')
      .filter((l) => l.trim() && !/-->/.test(l) && !/^\d+$/.test(l.trim()) && !/^WEBVTT/.test(l))
      .join(' ')
      .replace(/\s+/g, ' ');
  }
  return htmlToText(body);
}

const TRANSCRIPT_PREF = ['text/plain', 'text/html', 'application/json', 'text/vtt', 'application/x-subrip', 'application/srt'];

async function fetchTranscript(transcripts, errors, label) {
  const rank = (t) => {
    const i = TRANSCRIPT_PREF.indexOf(t.type);
    return i < 0 ? TRANSCRIPT_PREF.length : i;
  };
  const sorted = [...transcripts].sort((a, b) => rank(a) - rank(b));
  for (const t of sorted) {
    try {
      const text = transcriptToText(await fetchText(t.url, { timeoutMs: 20000 }), t.type);
      if (text.length > 200) return { text, source: 'feed transcript' };
    } catch (e) {
      errors.push(`${label}: transcript fetch failed (${e.message})`);
    }
  }
  return null;
}

async function buildPodcasts(sources) {
  const errors = [];
  const hours = sources.lookbackHours.podcasts;
  const shows = await mapLimit(sources.podcasts, 5, async (show) => {
    try {
      const items = parseFeed(await fetchText(show.rssUrl, { timeoutMs: 20000 }))
        .filter((i) => withinHours(i.publishedAt, hours))
        .slice(0, MAX_EPISODES_PER_SHOW);
      return mapLimit(items, 2, async (ep) => {
        const t = await fetchTranscript(ep.transcripts, errors, `${show.name} / ${ep.title}`);
        return {
          source: 'podcast',
          id: `podcast:${ep.guid}`,
          name: show.name,
          hosts: show.hosts,
          relevanceFilter: Boolean(show.relevanceFilter),
          title: ep.title,
          url: ep.link,
          publishedAt: ep.publishedAt,
          transcriptSource: t ? t.source : 'show notes only (no transcript in feed)',
          transcript: truncate(t ? t.text : htmlToText(ep.contentHtml || ep.summaryHtml), MAX_TRANSCRIPT)
        };
      });
    } catch (e) {
      errors.push(`${show.name}: ${e.message}`);
      return [];
    }
  });
  const podcasts = shows.flat().sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return { generatedAt: new Date().toISOString(), lookbackHours: hours, podcasts, stats: { podcastEpisodes: podcasts.length }, errors };
}

// -- Blogs ------------------------------------------------------------------

function extractArticle(html) {
  const main = html.match(/<article[\s\S]*?<\/article>/i)?.[0] || html.match(/<main[\s\S]*?<\/main>/i)?.[0] || html;
  const meta = (p) => html.match(new RegExp(`<meta[^>]+(?:property|name)="${p}"[^>]+content="([^"]+)"`, 'i'))?.[1]
    || html.match(new RegExp(`<meta[^>]+content="([^"]+)"[^>]+(?:property|name)="${p}"`, 'i'))?.[1];
  const ld = html.match(/"datePublished"\s*:\s*"([^"]+)"/)?.[1];
  return {
    title: meta('og:title') || htmlToText(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] || ''),
    publishedAt: meta('article:published_time') || ld || null,
    text: htmlToText(main)
  };
}

async function rssBlog(blog, hours, errors) {
  const exclude = blog.excludeUrlPattern ? new RegExp(blog.excludeUrlPattern) : null;
  const items = parseFeed(await fetchText(blog.feedUrl))
    .filter((i) => withinHours(i.publishedAt, hours) && !(exclude && exclude.test(i.link)))
    .slice(0, MAX_POSTS_PER_BLOG);
  return mapLimit(items, 3, async (i) => {
    let text = htmlToText(i.contentHtml || i.summaryHtml);
    if (text.length < 800 && i.link) {
      try {
        const art = extractArticle(await fetchText(i.link));
        if (art.text.length > text.length) text = art.text;
      } catch (e) {
        errors.push(`${blog.name}: could not fetch article ${i.link} (${e.message})`);
      }
    }
    return { title: i.title, url: i.link, author: i.author, publishedAt: i.publishedAt, content: truncate(text, MAX_ARTICLE) };
  });
}

async function scrapeBlog(blog, hours, errors) {
  const html = await fetchText(blog.indexUrl);
  const paths = [...new Set(
    [...html.matchAll(/href="([^"#?]+)"/g)]
      .map((m) => m[1].replace(blog.baseUrl, ''))
      .filter((h) => h.startsWith(blog.articlePathPrefix) && h.length > blog.articlePathPrefix.length + 8)
  )].slice(0, 8);
  const posts = await mapLimit(paths, 4, async (p) => {
    const url = blog.baseUrl + p;
    try {
      const art = extractArticle(await fetchText(url));
      if (!art.publishedAt) {
        errors.push(`${blog.name}: no publish date on ${url}, skipped`);
        return null;
      }
      const publishedAt = new Date(art.publishedAt).toISOString();
      if (!withinHours(publishedAt, hours)) return null;
      return { title: art.title, url, author: '', publishedAt, content: truncate(art.text, MAX_ARTICLE) };
    } catch (e) {
      errors.push(`${blog.name}: ${url} (${e.message})`);
      return null;
    }
  });
  return posts.filter(Boolean).slice(0, MAX_POSTS_PER_BLOG);
}

async function buildBlogs(sources) {
  const errors = [];
  const hours = sources.lookbackHours.blogs;
  const lists = await mapLimit(sources.blogs, 4, async (blog) => {
    try {
      const posts = blog.type === 'scrape' ? await scrapeBlog(blog, hours, errors) : await rssBlog(blog, hours, errors);
      return posts.map((p) => ({ source: 'blog', id: `blog:${p.url}`, name: blog.name, relevanceFilter: Boolean(blog.relevanceFilter), ...p }));
    } catch (e) {
      errors.push(`${blog.name}: ${e.message}`);
      return [];
    }
  });
  const blogs = lists.flat().sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  return { generatedAt: new Date().toISOString(), lookbackHours: hours, blogs, stats: { blogPosts: blogs.length }, errors };
}

// -- Repos ------------------------------------------------------------------

const NOISE_TITLE = /^(chore|ci|build|style|test)(\([^)]*\))?!?:|\bbump\b|dependabot|renovate|sync shared/i;

function isNoise(pr) {
  return pr.user?.type === 'Bot' || /\[bot\]$/.test(pr.user?.login || '') || NOISE_TITLE.test(pr.title);
}

function cleanBody(body) {
  return truncate((body || '').replace(/<!--[\s\S]*?-->/g, '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim(), 800);
}

async function buildRepos(sources) {
  const errors = [];
  const hours = sources.lookbackHours.repos;
  const headers = { accept: 'application/vnd.github+json' };
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const api = (path) => fetchJSON(`https://api.github.com/repos/${path}`, { headers, timeoutMs: 20000 });

  const repos = await mapLimit(sources.repos, 3, async (r) => {
    try {
      const [created, updated, releases] = await Promise.all([
        api(`${r.repo}/pulls?state=all&sort=created&direction=desc&per_page=50`),
        api(`${r.repo}/pulls?state=closed&sort=updated&direction=desc&per_page=50`),
        api(`${r.repo}/releases?per_page=10`)
      ]);
      const byNumber = new Map();
      for (const pr of [...created, ...updated]) {
        const isNew = withinHours(pr.created_at, hours);
        const isMerged = withinHours(pr.merged_at, hours);
        if ((!isNew && !isMerged) || isNoise(pr)) continue;
        byNumber.set(pr.number, {
          id: `pr:${r.repo}#${pr.number}:${pr.merged_at ? 'merged' : 'opened'}`,
          number: pr.number,
          title: pr.title,
          url: pr.html_url,
          author: pr.user?.login,
          status: pr.merged_at ? 'merged' : pr.state === 'open' ? (pr.draft ? 'draft proposal' : 'open proposal') : 'closed without merging',
          breaking: /!:/.test(pr.title) || /breaking/i.test(pr.title),
          createdAt: pr.created_at,
          mergedAt: pr.merged_at,
          labels: (pr.labels || []).map((l) => l.name),
          description: cleanBody(pr.body)
        });
      }
      // Merged first, then newest proposals.
      const changes = [...byNumber.values()]
        .sort((a, b) => (b.status === 'merged') - (a.status === 'merged') || b.createdAt.localeCompare(a.createdAt))
        .slice(0, MAX_PRS_PER_REPO);
      const rel = releases
        .filter((x) => withinHours(x.published_at, hours))
        .map((x) => ({ id: `release:${r.repo}@${x.tag_name}`, name: x.name || x.tag_name, tag: x.tag_name, url: x.html_url, publishedAt: x.published_at, notes: truncate(x.body || '', 1500) }));
      return {
        source: 'repo',
        name: r.name,
        repo: r.repo,
        what: r.what,
        url: `https://github.com/${r.repo}`,
        merged: changes.filter((c) => c.status === 'merged').length,
        proposals: changes.filter((c) => c.status !== 'merged').length,
        changes,
        releases: rel
      };
    } catch (e) {
      errors.push(`${r.repo}: ${e.message}`);
      return null;
    }
  });
  const active = repos.filter((r) => r && (r.changes.length || r.releases.length));
  return { generatedAt: new Date().toISOString(), lookbackHours: hours, repos: active, stats: { activeRepos: active.length, changes: active.reduce((s, r) => s + r.changes.length, 0) }, errors };
}

// -- Main -------------------------------------------------------------------

async function main() {
  const sources = await loadSources();
  // For testing: LOOKBACK_HOURS=336 widens every window.
  if (process.env.LOOKBACK_HOURS) {
    for (const k of Object.keys(sources.lookbackHours)) sources.lookbackHours[k] = Number(process.env.LOOKBACK_HOURS);
  }
  const jobs = {
    podcasts: () => buildPodcasts(sources),
    blogs: () => buildBlogs(sources),
    repos: () => buildRepos(sources),
    x: () => buildXFeed(sources)
  };
  const names = Object.keys(jobs).filter((n) => only.has(n));
  const results = await Promise.all(names.map((n) => jobs[n]().then((feed) => [n, feed])));
  for (const [n, feed] of results) {
    await writeJSON(join(ROOT, `feed-${n}.json`), feed);
    const errs = feed.errors?.length ? `, ${feed.errors.length} warnings` : '';
    console.error(`feed-${n}.json: ${JSON.stringify(feed.stats)}${errs}`);
    for (const e of feed.errors || []) console.error(`  - ${e}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
