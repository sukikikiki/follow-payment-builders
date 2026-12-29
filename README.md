# Follow Payment Builders

A daily digest of what the people building **agentic payments and stablecoins** are
shipping and saying: protocol authors, founders and product leads at Stripe, Tempo,
Circle, Visa, Coinbase and the open payment protocols.

Inspired by [Follow Builders](https://github.com/zarazhangrui/follow-builders), which does
the same for AI builders. Same philosophy: follow builders, not influencers.

## What you get

A digest in Claude (type `/payments-builders`) with four sections:

- **Protocol changes** — what changed this week in x402, MPP, ACP, UCP and AP2:
  merged changes, new proposals, breaking changes and releases
- **X** — notable posts from about 28 builders
- **Official blogs** — new posts from Stripe, Tempo, MPP, x402, Circle, a16z Frontier and Brainfood
- **Podcasts** — new episodes, summarized from their transcripts

In English, Chinese, or both.

## Sources

### Protocol repos (5)
| Protocol | Repo | What it is |
|---|---|---|
| x402 | [x402-foundation/x402](https://github.com/x402-foundation/x402) | HTTP 402 payments for agents and APIs |
| MPP | [tempoxyz/mpp-specs](https://github.com/tempoxyz/mpp-specs) | Machine-to-machine payments, by Tempo and Stripe |
| ACP | [agentic-commerce-protocol](https://github.com/agentic-commerce-protocol/agentic-commerce-protocol) | Agent checkout, by OpenAI and Stripe |
| UCP | [Universal-Commerce-Protocol/ucp](https://github.com/Universal-Commerce-Protocol/ucp) | Google-led agent commerce standard |
| AP2 | [google-agentic-commerce/AP2](https://github.com/google-agentic-commerce/AP2) | Signed proof of what a user let an agent buy |

### Podcasts (5)
Tokenized · Stable Takes · Money Code: Next · Cheeky Pint · Complex Systems

### Official blogs (8)
Stripe · Stripe Dev · Tempo · MPP · x402 Foundation · Circle · a16z Frontier · Brainfood

### Builders on X (28)
Patrick Collison, John Collison, Will Gaybrick, Jeff Weinstein, Emily Sands, Zach Abrams,
Matt Huang, Georgios Konstantopoulos, Liam Horne, Dan Romero, Jevgenijs Kazanins,
Jeremy Allaire, Sean Neville, David Marcus, Cuy Sheffield, Jesse Pollak, Erik Reppel,
Kevin Leffew, Asta Li, Lincoln Murr, Noah Levine, Robbie Petersen, Chuk, Simon Taylor,
Patrick McKenzie, and the x402, Tempo and Coinbase Developer accounts.

The full list, with feed URLs, is in [`config/default-sources.json`](config/default-sources.json).

## How it works

1. When you run `/payments-builders`, the scripts on your machine build four feed files:
   podcasts, blogs, repos and X. They are rebuilt if more than 12 hours old. No API keys needed.
2. Claude reads those files.
3. Claude turns them into the digest, using the plain-English prompts in [`prompts/`](prompts/).

Nothing runs on a schedule.

Nothing in the pipeline needs a paid API:
- **Podcasts and blogs** come from RSS. Several podcast feeds include transcripts.
- **Protocol repos** come from GitHub's free API.
- **X posts** come from Grok (see below), and every post is checked against X's free,
  public embed endpoint.

### X posts via Grok

Instead of the paid X API, X posts come from Grok:

1. Once a day, paste the prompt in [`inbox/GROK-PROMPT.md`](inbox/GROK-PROMPT.md) into Grok.
2. Give Grok's answer to Claude. Claude saves it to `inbox/x-YYYY-MM-DD.txt`.
3. [`scripts/import-x.js`](scripts/import-x.js) checks every link with X itself, keeps only
   real posts by listed builders, and uses X's own text and date. Grok's text is never used,
   so a misquoted or invented post can't reach the digest.

## Install (Claude Code)

```bash
git clone https://github.com/sukikikiki/follow-payment-builders.git ~/.claude/skills/payments-builders
```

Then type `/payments-builders` in Claude Code. Requires Node 20 or newer. No `npm install` needed:
the scripts have no dependencies.

## Run it yourself

```bash
cd scripts
node generate-feed.js                  # build all four feeds (a few seconds)
node generate-feed.js --only repos     # just one
node import-x.js                       # re-check inbox/ and rebuild feed-x.json
node prepare-digest.js --preview       # see what the next digest will contain
```

`LOOKBACK_HOURS=336 node generate-feed.js` widens every window, which helps when testing.

## Customizing

Tell Claude what you want ("make it shorter", "focus on stablecoin regulation", "switch to
Chinese"). It edits a copy of the prompt in `~/.follow-payment-builders/prompts/`, which
takes priority over the shipped prompts.

## Credits and license

The structure, the feed-file approach and the prompt style follow
[Follow Builders](https://github.com/zarazhangrui/follow-builders) by Zara Zhang (MIT).
The fetchers, the protocol repo tracker and the Grok inbox are new.

MIT. See [LICENSE](LICENSE).
