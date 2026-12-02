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

## Milestone 5.1 · Sponsor match-quality feedback

Sponsors can optionally rate an introduction as **Highly relevant**, **Somewhat relevant**, or **Not relevant** and update their rating independently of Accept or Decline. The store checks that the request belongs to the selected sponsor and that consent is active. A failed save preserves the last saved rating.

**Highly relevant matches** counts high ratings out of all currently rated, consent-active requests for the selected sponsor. Revocation hides the controls and excludes the request from the metric while preserving its historical rating. Reset Demo clears feedback with the requests.

The store reads version 1 and 2 records as unrated. The next successful change writes version 3 under the existing browser-local storage key, preserving requests, dispositions, and consent events. Each rated request stores its latest rating and timestamp. Repeating the same rating leaves that timestamp intact. Matching, Platinum placement, existing AI explanations, and introduction state transitions were unchanged.

### Final Codex development usage

| Metric | Value |
| --- | ---: |
| Implementation model | `gpt-6.2-sol` |
| Implementation tokens | 4,356,334 |
| Automated review tokens (3 reviews) | 156,448 |
| **Total Codex tokens** | **4,512,782** |
| Input tokens | 4,499,424 |
| Cached input tokens (included in input) | 4,431,104 |
| Non-cached input tokens | 68,320 |
| Output tokens | 13,358 |
| Reasoning output tokens (included in output) | 2,103 |
| Implementation duration | 4m 7.236s |
| Summed execution duration including reviews | 4m 16.578s |
| Wall-clock span | 4m 7.237s |

All three automated reviews ran within the implementation’s wall-clock span. The summed duration counts each run, including overlapping time. The wall-clock span measures elapsed time, and neither duration measures human effort.

### OpenAI provider usage

0 live API requests, 0 provider tokens, and $0 additional provider cost.

### Verification

| Check | Result |
| --- | --- |
| `npm test` | 114 tests passed across six files |
| `npx tsc --noEmit` | Passed |
| `npm run lint` | Zero errors, eight existing React Fast Refresh warnings |
| `env -u OPENAI_API_KEY npm run build` | Passed with existing chunk-size and Nitro option warnings |
| `env -u OPENAI_API_KEY npm run embeddings:check` | All 18 embeddings validated |
| Headless Chrome at 1366 px and 390 px | Feedback, keyboard updates, refresh, sponsor isolation, revocation and all three demo journeys passed |

TypeScript rejected the unsupported `exact` option in two new test selectors. Codex replaced it with anchored accessible-name matching, and all final checks passed. The correction was limited to test code and had no user-facing impact.

### Limitations

Feedback is synthetic and browser-local. Sponsor persona selection provides no production authentication. The prototype sends no real sponsor notifications and provides no cross-device delivery. Demo ratings cannot establish sponsor satisfaction or renewal impact.

## Verified milestone token subtotal

| Included milestones | Codex tokens |
| --- | ---: |
| Milestones 1–3.5 | 25,521,755 |
| Milestone 5 | 4,091,661 |
| Milestone 5.1 | 4,512,782 |
| **Combined verified milestone subtotal** | **34,126,198** |

This subtotal covers only the listed milestones. It excludes unaccounted usability refinements, deployment work, other activities, and OpenAI provider usage.
