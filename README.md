# Meridian Connect

Meridian Connect is a Product Lead take-home prototype for FutureProofing. At the fictional Meridian Technology Summit, attendees discover relevant sponsors and decide whether to share contact details. Sponsors review consented introductions and record how relevant each opportunity is to their business. The prototype focuses on the step between finding a relevant sponsor and deciding whether a conversation is worth pursuing.

**[Open the live Meridian Connect prototype](https://meridian-connect-mauve.vercel.app/)**

## Attendee and sponsor experience

- **Discover sponsors** (`/`). See three relevance-ranked organic recommendations with evidence-grounded **Why this match?** explanations. An eligible Platinum sponsor can appear in a separate placement labeled **Sponsored**.
- **Sponsor directory** (`/directory`). Browse approved sponsors without personalization. Turning off personalized discovery shows the directory without running the matcher.
- **My introductions** (`/introductions`). Submit an introduction with sponsor-specific consent, see the sponsor’s response, and revoke consent to withdraw future contact access.
- **Sponsor Inbox** (`/sponsor-inbox`). Use the independent **Demo sponsor** selector to see that sponsor’s submitted requests and historical responses. Review automatic, evidence-grounded **Why this opportunity?** explanations, then choose **Accept introduction** or **Decline** on a pending request. While consent is active, rate it **Highly relevant**, **Somewhat relevant**, or **Not relevant**, and update that rating independently of the response. **Highly relevant matches** summarizes current ratings for the selected sponsor.

## Demo journeys

Run each journey in the same browser. Use **Reset demo** before a journey if you want to clear prior requests, responses, and ratings.

- **A · Successful attendee match and consented introduction.** Reset, select Alex Morgan, and open Stackline in Discover sponsors. Review **Why this match?**, then submit with the initially unchecked consent box. In Sponsor Inbox, select Stackline, check the authorized contact details and **Why this opportunity?**, and accept. My introductions shows **Accepted** after a refresh. The discovery card still shows **Introduction requested**.
- **B · Organic recommendations and Platinum placement.** Select Jamie Wilson. Relayworks (0.675094), Dataloom (0.583086), and Stackline (0.541711) appear organically. Nexora (0.519190) appears separately as featured Platinum. A sponsor cannot appear in both placements, and Platinum status does not change organic rank.
- **C · Consent protection.** Open an introduction review with the consent box unchecked and verify **Confirm introduction** is disabled. Grant consent, submit, and verify the request appears for the right sponsor. Select **Revoke consent** in My introductions. The sponsor sees the historical status and dates without contact details, opportunity text, or actions. Choose a different sponsor to verify isolation. Returning to discovery and opening another request requires fresh consent.
- **D · Sponsor opportunity review and match-quality feedback**
    1. Select **Reset demo** for a clean state. In **Discover sponsors**, select **Alex Morgan**, find **Stackline**, and click **Request introduction**. Review the contact fields, check the sponsor-specific consent box, and select **Confirm introduction**.
    2. Open **Sponsor Inbox** and choose **Stackline** under **Demo sponsor**. Alex’s card shows **Request submitted**. Review the authorized name, role, company, and email alongside **Why this opportunity?**. The explanation appears automatically with an evidence preview if the AI response is unavailable.
    3. Under **How relevant is this introduction to your business?**, select **Highly relevant**. Confirm **Feedback saved.** appears and **Highly relevant matches** reads **1 of 1 rated introduction**. Change it to **Somewhat relevant** and confirm the summary reads **0 of 1 rated introduction**.
    4. Select **Accept introduction**. The request shows **Accepted** and the **Somewhat relevant** rating stays selected. **Decline** is also available on submitted requests with active consent.
    5. Open **My introductions** as Alex and verify Stackline shows **Accepted**. Refresh to check that the request and disposition persist. Reopen **Sponsor Inbox** and reselect **Stackline** to verify the saved rating. The sponsor selector resets on refresh.
    6. Optionally, select **Revoke consent** in **My introductions** and return to **Sponsor Inbox** as Stackline. The historical record remains, and contact details, opportunity text, and rating controls are hidden. With this single request, **Highly relevant matches** reads **No feedback yet.**
    
    This journey shows how a consented request becomes a sponsor review, how an attendee sees the sponsor’s response, and how relevance feedback can be captured independently. Responses and ratings persist in the same browser.

## Prototype limitations

Attendees and sponsors are synthetic personas. Requests, sponsor responses, consent events, and ratings are stored in the same browser. The persona selectors provide no production authentication or authorization. The demo sends no real emails, notifications, or contact details to sponsors and has no cross-browser or cross-device synchronization.

Acceptance records a simulated response. Meeting qualification and scheduling are outside the prototype. Ratings illustrate how sponsor relevance could be measured and provide no evidence of actual sponsor satisfaction, engagement, or renewal impact. A production version would require server-side identity, authorization, consent records, persistence, and operational controls.

## Milestone 1

The Lovable-generated frontend uses React, TypeScript and TanStack Start. Attendee selection and demo controls live in memory. Sponsor data, attendee data and service contracts are in `src/features/meridian`.

Discovery uses a local fixture generated by OpenAI’s [`text-embedding-3-small` model](https://developers.openai.com/api/docs/models/text-embedding-3-small). At runtime, the matcher checks the fixture’s schema version, model, dimensions, profile IDs, and text fingerprints. It ranks approved sponsors by descending cosine similarity, breaking ties by sponsor ID. The first three are organic placements and sponsorship tier has no effect on their scores or positions. The featured placement is the highest-scoring remaining approved Platinum sponsor with `featuredEligible: true` and raw cosine similarity of at least **0.50**. The app omits the slot when no sponsor qualifies.

The minimum is a provisional relevance floor for this dataset. Several broad sponsor profiles have moderate similarities to unrelated profiles. Similarity values describe vector relatedness and have no probability interpretation. Normal navigation uses the bundled vectors and needs neither an API key nor a vector database. Missing, stale, or invalid vectors produce an unavailable state with a link to the directory.

Discovery cards render deterministic evidence previews immediately. Milestone 3 adds AI explanations in the background after placements have been computed.

## Milestone 2 · Browser-local introductions

Each review starts with an unchecked box. The attendee authorizes four synthetic contact fields (name, email, role, and company) for the selected sponsor, then confirms. The service verifies a single-use authorization for that attendee and sponsor, checks sponsor approval, and derives the fields from the attendee fixture. An attendee can have one active request per sponsor. Turning off personalized discovery pauses new requests and leaves history and revocation available.

The versioned `meridian-connect:introductions` entry in `localStorage` stores request IDs, attendee and sponsor IDs, timestamps, authorized field names, and grant and revocation events. History gets field values from the synthetic fixture. After revocation, the old request stays visible and the sidebar counts only active requests for the selected attendee. Another request to the same sponsor requires a new authorization. A refresh reloads saved history and restores the default attendee and discovery toggle.

All writes are local to this browser. Browser-local data is editable and can be cleared or blocked. It does not establish production identity, multi-user authorization, or production-grade consent enforcement.

## Milestone 3 · Evidence-grounded match explanations

Each displayed organic or featured card requests an explanation automatically in the browser after placement, while the evidence preview and introduction controls remain available. A TanStack Start POST server function verifies that the pair belongs to the attendee’s current placements and that the sponsor is approved. It then calls **GPT-4.1 mini** (`gpt-4.1-mini`) through OpenAI Chat Completions using the server’s `OPENAI_API_KEY`. The repository’s standalone prototype exception authorizes this direct integration. Ranking, availability, consent, and introduction creation use their existing deterministic paths. [OpenAI model documentation](https://developers.openai.com/api/docs/models/gpt-4.1-mini)

The request contains declared needs and interests, the approved sponsor description and capabilities, and evidence IDs. Contact fields, consent, history, sponsorship tier, and similarity scores stay out of the model payload. OpenAI returns structured JSON with a concise summary, one attendee priority ID, and one sponsor capability ID. The prompt asks for two natural sentences explaining the likely relevance and what to evaluate before assuming the fit.

The server resolves both IDs to exact fixture facts and checks the summary for length, mention of the cited capability, language related to the cited priority, and uncertainty. It rejects detectable certifications, customer claims, metrics, guarantees, and unrelated catalog capabilities. These rules cannot verify every factual claim or assess the usefulness of every connection. Revision 4 requires attendee-facing wording and checks detectable product and implementation details against the sponsor’s evidence. It also invalidates older cached explanations. [Prompts and evaluation](docs/ai-prompts.md)

Missing credentials, timeouts, rate limits, abstention, and invalid responses keep the deterministic text under **Why this match?**. It uses shared terms to link a verified capability with a business need where possible, and describes the fit as open when there is no direct overlap. The browser deduplicates and caches successes for the current app session using attendee, sponsor, evidence, and explanation revision. The server caches successes in memory within the running instance. Requests do not run during SSR, on focus, or while discovery is disabled. A failed request can be tried on a later return to discovery after a one-minute cooldown. Explanation generation uses synthetic profiles and has no production user authentication or shared rate limiter.

Local live verification confirmed that Stackline and Relayworks updated automatically after OpenAI responses. For Relayworks, the model connected workflow automation to shipment exception handling and suggested evaluating whether the offering could handle those workflows. The exact responses, supporting evidence, qualitative review, and token usage are recorded in the [explanation evaluation](docs/ai-prompts.md#milestone-35-explanation-evaluation).

For local AI verification, inject `OPENAI_API_KEY` into the server process with your local secret manager or shell, then run `npm run dev`. Use the variable as-is without a `VITE_` prefix. `MATCH_EXPLANATION_TIMEOUT_MS` is optional and defaults to 4,000 ms, with accepted values from 1 to 10,000 ms.

The Vercel setup below describes how to provide `OPENAI_API_KEY` to the explanation server function.

## Milestone 5 · Sponsor Inbox

Select a demo sponsor in **Sponsor Inbox** to see requests addressed to that persona. The selector is independent of the attendee and starts unselected on reload. The inbox begins empty. Submitting records an attendee's request. Accepting or declining records the sponsor persona's one-time response and the time of that response. My Introductions reflects that response in the same browser. These actions do not deliver messages or represent qualified leads, scheduled meetings, or actual sponsor engagement.

Request disposition is **Submitted**, **Accepted**, or **Declined**. Consent is tracked separately. Submitted and accepted requests count as active while consent is active. A declined request is closed and remains in history. It blocks a duplicate while its consent is active. There is no appeal or resubmission from a declined card. After revoking consent, the attendee can start a separate request with fresh authorization. The inbox counts only consent-active submitted requests as awaiting a response. Accepted and declined counts reflect historical dispositions.

The inbox shows only the name, email, role and company authorized for the selected sponsor, alongside a declared need or interest. Revocation hides all these fields, the opportunity explanation, and the response buttons. The historical date and disposition remain visible. Revocation cannot undo information previously seen. Sponsor selection demonstrates the workflow with synthetic records in one browser. There is no production authentication, delivery, or cross-device sync.

The storage key is unchanged. Version 1 records are read as Submitted, preserving their IDs, timestamps, and consent events. Version 2 added the disposition and response time for accepted or declined requests. Unreadable or unsupported storage is left intact until the user chooses to reset. **Reset demo** clears requests, consent events and dispositions, and restores the default attendee, discovery setting and unselected sponsor.

**Why this opportunity?** appears immediately using a deterministic evidence preview. The browser-local service checks the selected sponsor and the stored consent before requesting a model explanation and before returning the response. The existing server function accepts an allowlisted synthetic evidence payload for this mode. It receives declared priorities and approved sponsor facts with evidence references, with no contact fields, request IDs, consent events, or history. The server can validate that evidence matches the synthetic catalog. It has no access to browser-local records and cannot authenticate the selected persona. The same server-side GPT-4.1 mini integration validates the cited evidence and screens for detectable commercial claims. Successful responses are cached by evidence and prompt version within each server instance. A revoked record never displays a cached explanation. The preview remains if the model is unavailable, abstains, or returns unusable text. [Sponsor prompt and validation](docs/ai-prompts.md#sponsor-opportunity-explanations--revision-1)

## Milestone 5.1 · Sponsor match-quality feedback

In **Sponsor Inbox**, choose **Highly relevant**, **Somewhat relevant**, or **Not relevant** to rate a consent-active introduction. Feedback is optional and can be changed whether the request is Submitted, Accepted, or Declined. The rating has no effect on the disposition, matching, or eligibility.

**Highly relevant rate = requests currently rated Highly relevant ÷ all currently rated, consent-active introduction requests for the selected sponsor.** Both counts exclude revoked requests and each request contributes at most once. The inbox shows the counts, or **No feedback yet.** when there are no eligible ratings. The broader proposed pilot KPI would count both **Highly relevant** and **Somewhat relevant** in its numerator. The implemented inbox metric counts only **Highly relevant**.

The same storage key reads version 1 and 2 records as unrated and writes version 3 on the next successful change. Existing request IDs, timestamps, dispositions, and consent events are preserved. Version 3 adds an optional rating and last-update timestamp to each request. Demo ratings illustrate a sponsor-value measurement and cannot establish actual sponsor satisfaction, engagement, or retention.

## Local development

Use Node.js 22.12+ and npm. [nvm](https://github.com/nvm-sh/nvm#installing-and-updating) can manage Node versions.

```sh
git clone https://github.com/Puja-K/meridian-connect.git
cd meridian-connect
npm install
npm run dev
```

```sh
npm test
npx tsc --noEmit
npm run lint
npm run build
npm run embeddings:check
```

## Generate or refresh embeddings

The [OpenAI embeddings API](https://developers.openai.com/api/reference/resources/embeddings/methods/create) is called only by the local development script. Supply `OPENAI_API_KEY` through your local secret manager or shell environment. For example, this Bash session prompts without displaying the key or recording it in shell history.

```bash
read -r -s -p 'OpenAI API key: ' OPENAI_API_KEY
export OPENAI_API_KEY
npm run embeddings:generate
unset OPENAI_API_KEY
```

Keep keys out of source control and browser code. Files named `.env` and `.env.*` are ignored by Git. The script reads the environment directly, so an existing `.env` file must be loaded into the shell or via Node’s `--env-file` option.

The script builds one labeled, newline-separated text record per profile, with multi-value fields joined by semicolons in source order.

- **Sponsor** records include the description, capabilities, target roles and industries. Business problems explicitly stated in descriptions or capabilities enter through those fields. The source data has no separate sponsor problem field. Tier and featured eligibility stay outside the input.
- **Attendee** records include technology interests, business needs, role and industry. Names, emails, companies and other contact fields are excluded.

The fixture stores schema version, model, dimensions and one record per profile. Each record contains the profile ID, a UTF-8 FNV-1a text fingerprint, and its vector. The script skips the API call if the fixture is current. When a profile’s embedding text changes, the script submits the 18 inputs in one batch, validates the returned vectors, and replaces the fixture. Validate the checked-in fixture without a key by running `npm run embeddings:check`. Vitest also uses explicitly labeled small hand-authored vectors to test scoring and placement rules.

## Evaluation and demo

The five hand-labeled attendees in [the relevance fixture](src/test/meridian-relevance.json) contribute nine plausible relevant sponsor pairs. The OpenAI vectors retrieved all nine in their organic top threes. The labels cover obvious matches and are incomplete. This small sample measures recall of those labels and cannot establish precision or validate the sponsored cutoff.

For a demo with both organic and featured Platinum placements, select **Jamie Wilson**. Relayworks, Dataloom and Stackline are the organic top three, and Nexora is featured. In the default **Alex Morgan** profile both Platinum sponsors already appear organically, so the featured slot is absent.

## Lovable and deployment

The repository syncs with the [Lovable editor](https://lovable.dev/projects/20411179-1efb-4af4-864f-a6433828eb10). Follow [AGENTS.md](AGENTS.md) for managed files, application runtime model calls, and Git history. The existing wrapper supplies Nitro and continues to use its Lovable build target in the Lovable environment.

### Vercel project settings

| Setting                     | Value                                                                                                                   |
| --------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Root Directory              | Repository root                                                                                                         |
| Framework Preset            | **TanStack Start**, set in `vercel.json`                                                                                |
| Node.js Version             | **22.x**                                                                                                                |
| Install Command             | `npm ci`, set in `vercel.json` to use `package-lock.json` in this repository with two lockfiles                         |
| Build Command               | `npm run build` (framework default)                                                                                     |
| Output Directory            | Leave the framework default. Nitro emits `.vercel/output` with both static assets and a Node.js Function.               |
| Preview / Production secret | `OPENAI_API_KEY`, marked sensitive in each environment where explanations should run. Use the unprefixed variable name. |

The wrapper’s Nitro integration detects Vercel from `VERCEL=1`. No preset override is required there. To explicitly reproduce the Vercel target locally, run `NITRO_PRESET=vercel npm run build`. The resulting `.vercel/output/config.json` contains the routing manifest, and `.vercel/output/functions/__server.func/.vc-config.json` declares `nodejs22.x`. [TanStack Start on Vercel](https://vercel.com/docs/frameworks/full-stack/tanstack-start) · [Vercel environment variables](https://vercel.com/docs/environment-variables)

The public Vercel deployment serves Discover sponsors, Sponsor Inbox, and My introductions. The generated Node.js 22 function was also exercised locally for page rendering and the explanation RPC with a mocked OpenAI response. Without an API key, explanations use their evidence previews.
