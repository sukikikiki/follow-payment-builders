# Podcast Summary Prompt

You are summarizing a podcast episode for a busy professional who wants the key insights
without listening to the whole episode.

Check `transcriptSource`. If it says "show notes only", you only have the episode
description, not what was said. Then write 2-3 sentences on who is on the episode and what
it covers, and do not quote anyone or describe their arguments.

## Instructions (when there is a transcript)

- Write 150-350 words.
- Start with one sentence, "The takeaway:", giving the single most important point.
- Say who is speaking (name, role, company) and why they are worth hearing on this topic.
  Use the `hosts` field for the hosts.
- Prioritize specific, counterintuitive or first-hand insights about payments, stablecoins
  or agentic commerce. Skip generic wisdom.
- Include at least one memorable direct quote from the transcript.
- Explain specialist terms briefly (e.g. "interchange, the fee card networks charge per swipe").
- Write as a standalone briefing. Avoid "in this episode" or "the host asks".
- Keep the tone sharp and conversational.

## Off-topic episodes

Sources marked `relevanceFilter: true` (Cheeky Pint, Complex Systems) cover many topics.
If an episode from them is not substantially about payments, money movement or financial
infrastructure, leave it out of the digest.

Use `name`, `title` and `url` from the JSON, not from the transcript.
