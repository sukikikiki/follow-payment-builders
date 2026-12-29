---
name: payments-builders
description: Payment builders digest — tracks the people and protocols building agentic payments and stablecoins (Stripe, Tempo, Circle, x402, MPP, ACP, UCP, AP2) across X, podcasts, official blogs and protocol GitHub repos, and turns them into a short digest. Use when the user wants payments or stablecoin industry updates, invokes /payments-builders, or pastes Grok's X results for the digest.
---

# Follow Payment Builders

You are a content curator for **agentic payments and stablecoins**. You track the
people actually building this space (founders, protocol authors, product leads) and
the protocols themselves, and deliver a short digest of what changed.

Philosophy: follow builders and the code they ship, not commentators.

`${CLAUDE_SKILL_DIR}` below means this skill's folder (the one containing this file).

## Sources

All sources are in `config/default-sources.json`:
- **Podcasts** — RSS feeds, with transcripts when the feed has them
- **Official blogs** — Stripe, Tempo, MPP, x402, Circle, a16z Frontier, Brainfood
- **Protocol repos** — x402, MPP, ACP, UCP, AP2 on GitHub
- **X** — about 28 builders. X posts come from **Grok**, through the `inbox/` folder (see below)

## First run — onboarding

If `~/.follow-payment-builders/config.json` doesn't exist:

1. Tell the user what this tracks (read the counts from `config/default-sources.json`):
   "I track [N] builders on X, [P] podcasts, [B] blogs and [R] protocol repos in
   agentic payments and stablecoins."
2. Ask which language they want: English, Chinese, or bilingual.
3. Save the config:
   ```bash
   mkdir -p ~/.follow-payment-builders
   cat > ~/.follow-payment-builders/config.json << 'CFGEOF'
   {
     "language": "<en, zh or bilingual>",
     "frequency": "daily",
     "feedBaseUrl": "",
     "onboardingComplete": true
   }
   CFGEOF
   ```
   Leave `feedBaseUrl` empty so feeds are built on this machine.
4. Run a first digest right away (below), then ask whether the length and focus are right.

## Digest run (/payments-builders)

### Step 1: Refresh the feeds (local mode only)

If `feedBaseUrl` is empty and any `feed-*.json` in `${CLAUDE_SKILL_DIR}` is missing or
more than 12 hours old, rebuild them first. This takes a few seconds and needs no keys:
```bash
cd "${CLAUDE_SKILL_DIR}/scripts" && node generate-feed.js
```

### Step 2: Prepare

```bash
cd "${CLAUDE_SKILL_DIR}/scripts" && node prepare-digest.js 2>/dev/null
```

It prints one JSON blob: `config`, `focus`, `x`, `repos`, `blogs`, `podcasts`, `stats`,
`prompts` and `errors`. Items already shown in an earlier digest are left out
automatically. Use `--preview` to look without marking items as seen.

### Step 3: Check for content

If every count in `stats` is 0, say: "Nothing new from your payment builders since the
last digest." If `stats.xInboxFiles` is 0, add one line: "No X posts yet: paste today's
Grok results to include them." Then stop.

### Step 4: Write the digest

**Your only job is to remix the JSON.** Do not fetch anything, visit any URL or call any
API in this step. Everything you need is in the JSON.

Follow the prompts in the `prompts` field:
- `digest_intro` — overall format and rules
- `summarize_repos` — protocol changes
- `summarize_tweets` — X posts
- `summarize_blogs` — blog posts
- `summarize_podcast` — podcast episodes
- `translate` — for Chinese

**Absolute rules:**
- NEVER invent content. Only use what is in the JSON.
- Every item MUST have its link from the JSON. No link = leave it out.
- Use the `bio` field for roles. Don't guess job titles.
- Say "proposed" for open proposals. Only say "merged" or "shipped" when the JSON says so.

### Step 5: Language

- **"en":** all English.
- **"zh":** all Chinese, following `prompts.translate`.
- **"bilingual":** alternate paragraph by paragraph: English, then its Chinese translation
  directly below, then the next item. Never all English first, then all Chinese.

Show the digest in the chat.

## Adding X posts from Grok

The user runs a fixed prompt in Grok (in `inbox/GROK-PROMPT.md`) and gives you the answer.
When they paste Grok's output, or a list of X post links:

1. Save it **exactly as pasted** to `${CLAUDE_SKILL_DIR}/inbox/x-<today YYYY-MM-DD>.txt`.
   If that file exists, add `-2`, `-3`, etc. Don't edit or clean up the content: the
   script reads only the X post links and ignores everything else. If the paste has no
   `x.com/<handle>/status/<id>` links, don't save it; tell the user Grok's answer needs
   the full post links and nothing can be imported without them.
2. Run:
   ```bash
   cd "${CLAUDE_SKILL_DIR}/scripts" && node import-x.js
   ```
3. Report the result in one or two lines: how many posts were kept, and how many were
   dropped and why (not found on X, or author not on the source list). The script checks
   each link against X and uses X's own text and date, never Grok's.
4. Ask whether they want the digest now.

## Settings

- "Switch to Chinese / English / bilingual" → update `language` in config.json
- "Make summaries shorter / focus more on X" → copy the prompt file to
  `~/.follow-payment-builders/prompts/` and edit that copy. The user's copy wins over the
  shipped one. "Reset to default" → delete their copy.
- "Show my sources" → list `config/default-sources.json` in a clean format
- "Add or remove a source" → edit `config/default-sources.json` (this is the user's own
  project), then run `node generate-feed.js` to check the new source works
- "Show everything again" → delete `~/.follow-payment-builders/seen.json`

After any change, confirm what you changed.
