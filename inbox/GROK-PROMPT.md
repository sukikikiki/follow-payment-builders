# Daily Grok prompt for X posts

Paste the prompt below into Grok once a day. If your Grok app can schedule tasks,
schedule it daily so you only need to copy the answer.

Then copy Grok's whole answer as text and paste it to Claude in Claude Code, saying
"add these X posts". No file needed: Claude saves it here as `x-YYYY-MM-DD.txt` and
checks every post.

You don't need to clean anything up. Only the X post links are read; everything else in
Grok's answer is ignored. Every link is checked against X, the real text and date come
from X, and anything that doesn't exist or isn't by a listed builder is dropped.
**The links are what matter.** If Grok's answer has no `x.com/.../status/...` links,
nothing can be imported, so ask Grok to add them.

If Grok's results look thin, split the account list in two and run it twice.

Keep the account list in sync with `x_accounts` in `config/default-sources.json`.

---

```text
Search X for posts from the last 24 hours by these accounts:
@patrickc @collision @gaybrick @jeff_weinstein @emilygsands @zcabrams
@matthuang @gakonst @liamihorne @dwr @jevgenijs @jerallaire @psneville
@davidmarcus @cuysheffield @jessepollak @programmer @kleffew94 @asta_li
@MurrLincoln @nlevine19 @robbiepetersen_ @chuk_xyz @sytaylor @patio11
@x402 @tempo @CoinbaseDev

Rules:
- Only include original posts and quote posts written by these accounts. Skip replies under 20 words and plain reposts.
- Every post must have its full link written out as plain text, like https://x.com/patrickc/status/1234567890123456789. Don't hide links behind words or citation numbers. If you can't find the link, leave the post out.
- Do not guess or invent posts. If an account posted nothing, leave it out.

Put your whole answer inside one code block, so the links stay as plain text and are not turned into link previews. Inside the code block, one post per line, in this format:
@handle — https://x.com/<handle>/status/<id> — one-line summary
```

**Copying the answer:** use the copy button on Grok's code block. Check that each link ends
in a long number (the post ID). A link like `x.com/dwr/status` with nothing after it can't
be imported.
