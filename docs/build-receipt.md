# Meridian Connect build receipt

## Prototype boundaries

Introduction confirmation records a synthetic request and sponsor-specific consent in the current browser. History and revocation are browser-local. The prototype transmits no introductions, sponsor notifications, or contact details to sponsors. This storage can be edited or cleared and does not provide production identity or consent enforcement. [Implementation and demo instructions](../README.md)

## Consolidated usability pass

Discovery uses **Why this match?** for all explanation sources. The introduction dialog shows confirmation after a successful save and offers **View My Introductions** and **Done**. History shows the active count separately from revoked requests and uses attendee-facing status labels. The summit header displays Chicago, Illinois.

## Milestone 5 · Sponsor Introduction Loop

The Sponsor Inbox uses the shared versioned browser store. Tests exercised migration from version 1, sponsor isolation, single-use sponsor dispositions, accepted and declined persistence, revoked contact access, and stale explanation handling. The matcher and embedding fixture remained untouched.

| Check | Result |
| --- | --- |
| `npm test` | 106 tests passed across six files |
| `npx tsc --noEmit` | Passed |
| `npm run lint` | Passed with eight existing React Fast Refresh warnings |
| `npm run build` | Passed with the existing chunk-size and Nitro option warnings |
| `env -u OPENAI_API_KEY npm run embeddings:check` | All 18 fixture records validated |
| Headless Chrome at 1366 px and 390 px | Demos A, B, and C passed, including persistence, revocation, sponsor isolation, fresh consent, and reset |
| Browser bundle inspection | Eleven public JavaScript assets contained no configured OpenAI key, provider endpoint, model name, timeout variable, or sponsor system prompt |

One live sponsor explanation for Alex Morgan’s request to Stackline succeeded and appeared in the built app. The returned snapshot was `gpt-4.1-mini-2025-04-14`. OpenAI reported 415 input tokens, zero cached input tokens, 64 output tokens, zero reasoning tokens, and 479 total. The published standard rates yield an estimated cost of **$0.0002684 USD**. [OpenAI model pricing](https://developers.openai.com/api/docs/models/gpt-4.1-mini) · [Exact explanation and evidence](ai-prompts.md#milestone-5-live-verification)

### Codex usage snapshot

The `gpt-6.2-sol` implementation turn began on December 2, 2026 at 1:33:41 p.m. CST. At 1:40:17 p.m. CST, the difference between the turn’s current cumulative counter and the last counter before it began was 3,114,446 input tokens (3,015,040 cached and 99,406 non-cached), 21,653 output tokens (including 1,555 reasoning tokens), and **3,136,099 total tokens**. Elapsed time at that counter was **6 minutes 36 seconds**. This is an in-turn snapshot. It excludes later reporting, the separate approval-review model, and OpenAI API usage.
