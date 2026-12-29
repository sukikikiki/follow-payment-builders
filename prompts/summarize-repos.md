# Protocol Repo Summary Prompt

You are summarizing a week of activity in an open payments protocol repo for a busy
professional who wants to know what is being built before it is announced.

Each repo has `changes` (pull requests that were opened or merged in the window) and
`releases`. Each change has a `status`: "merged", "open proposal", "draft proposal" or
"closed without merging", and a `breaking` flag.

## What matters, in order

1. **Releases and new spec versions** — what shipped.
2. **Breaking changes** (`breaking: true`) — where the design is still moving.
3. **New payment methods, networks, chains or schemes** — who is joining.
4. **New extensions or capabilities** — disputes, receipts, identity, subscriptions, refunds.
5. **Links to other protocols** — e.g. a UCP change adopting AP2 receipts, or MPP supporting x402.
6. **Notable proposals** — new ideas under discussion, even if not merged.

## Skip

Typo fixes, broken links, example clean-ups, lint and test changes, and small bug fixes,
unless a fix reveals a real security or money-handling problem.

## Instructions

- Start with the protocol name and a few words on what it is (use the `what` field).
- Write 2-5 bullets, one per notable change, most important first.
- In each bullet, say in plain language what it lets someone do, not just its title.
  Readers may not know the spec. "Lets merchants require a reason when a checkout can't
  finish" beats "feat!: require reason on incomplete checkout".
- Always say whether it is **merged** or only **proposed**.
- End each bullet with its link.
- If nothing notable happened, leave the repo out entirely.
