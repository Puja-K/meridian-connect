import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attendees, sponsors } from "@/features/meridian/data";
import { createIntroductionStore } from "@/features/meridian/introduction-store";
import {
  buildExplanationEvidence,
  fallbackExplanation,
  fallbackOpportunity,
} from "@/features/meridian/explanation-evidence";
import {
  createExplanationGenerator,
  explainDisplayedMatch,
  explainSyntheticOpportunity,
} from "@/features/meridian/explanation.server";
import { sponsorServices } from "@/features/meridian/services";
import type { OpportunityExplanation } from "@/features/meridian/types";

const jamie = attendees.find(({ id }) => id === "a8")!;
const relayworks = sponsors.find(({ id }) => id === "s5")!;
const evidence = buildExplanationEvidence(jamie, relayworks);
const fallback = fallbackExplanation(jamie.id, relayworks.id, evidence);
const context = { evidence, fallback };
const valid = {
  priorityId: "attendee-need-1",
  capabilityId: "sponsor-capability-1",
  summary:
    "Workflow automation may help your team evaluate how shipment exceptions move through the handling process. Reviewing where exceptions currently require manual follow-up could reveal whether the sponsor’s offering fits the workflow you want to automate.",
};

function reply(content: string) {
  return Response.json({ choices: [{ finish_reason: "stop", message: { content } }] });
}

const openai = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();

beforeEach(() => {
  vi.stubEnv("OPENAI_API_KEY", "mock-test-key");
  vi.stubEnv("MATCH_EXPLANATION_TIMEOUT_MS", undefined);
  openai.mockReset().mockImplementation(async () => reply(JSON.stringify(valid)));
  vi.stubGlobal("fetch", openai);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Grounded match explanations", () => {
  it("accepts structured output and returns exact source records", async () => {
    expect(await createExplanationGenerator()(context)).toEqual({
      attendeeId: "a8",
      sponsorId: "s5",
      source: "llm",
      summary: valid.summary,
      matchedNeeds: [
        { evidenceId: "attendee-need-1", text: "Automate shipment exception handling." },
      ],
      relevantCapabilities: [{ evidenceId: "sponsor-capability-1", text: "Workflow automation" }],
      evidenceIds: ["attendee-need-1", "sponsor-capability-1"],
    });
    const [url, request] = openai.mock.calls[0]!;
    expect(url).toBe("https://api.openai.com/v1/chat/completions");
    expect(request.headers).toMatchObject({ Authorization: "Bearer mock-test-key" });
    const body = JSON.parse(String(request.body));
    expect(body).toMatchObject({
      model: "gpt-4.1-mini",
      max_completion_tokens: 256,
      store: false,
      response_format: { type: "json_schema", json_schema: { strict: true } },
    });
    const payload = JSON.parse(body.messages[1].content);
    expect(payload).toEqual(evidence);
    expect(Object.keys(payload).sort()).toEqual([
      "attendeePriorities",
      "sponsorCapabilities",
      "sponsorDescription",
    ]);
    for (const value of [jamie.id, jamie.name, jamie.email, jamie.company, relayworks.name]) {
      expect(body.messages[1].content).not.toContain(value);
    }
    expect(body.messages[1].content).not.toMatch(
      /authorized|consent|phone|history|tier|featuredEligible/i,
    );
  });

  it.each([
    ["invalid JSON", "{"],
    ["invalid schema", JSON.stringify({ ...valid, summary: 4 })],
    ["unknown attendee evidence", JSON.stringify({ ...valid, priorityId: "attendee-need-99" })],
    ["unknown capability", JSON.stringify({ ...valid, capabilityId: "sponsor-capability-99" })],
    [
      "swapped evidence IDs",
      JSON.stringify({ ...valid, priorityId: valid.capabilityId, capabilityId: valid.priorityId }),
    ],
    ["empty text", JSON.stringify({ ...valid, summary: "  " })],
    ["long text", JSON.stringify({ ...valid, summary: valid.summary.repeat(3) })],
    [
      "old copied question template",
      JSON.stringify({
        ...valid,
        summary:
          "Ask how the sponsor’s workflow automation could support your priority of automating shipment exception handling. A conversation could help clarify whether the option matches your current workflow requirements.",
      }),
    ],
    [
      "unsupported capability in prose",
      JSON.stringify({
        ...valid,
        summary: valid.summary.replace(
          "workflow you want to automate",
          "workflow and its fraud detection feature",
        ),
      }),
    ],
    [
      "unrelated catalog capability",
      JSON.stringify({
        ...valid,
        summary: valid.summary.replace(
          "workflow you want to automate",
          "workflow that uses its cloud governance capability",
        ),
      }),
    ],
    [
      "missing cited capability in prose",
      JSON.stringify({
        ...valid,
        summary: valid.summary.replace("Workflow automation", "This offering"),
      }),
    ],
    [
      "unrelated priority in prose",
      JSON.stringify({
        ...valid,
        summary:
          "Workflow automation may be a useful area to explore in your work on cloud costs. Comparing your options could help determine whether the offering fits your current budget priorities.",
      }),
    ],
    [
      "fabricated certification",
      JSON.stringify({
        ...valid,
        summary: valid.summary.replace(
          "where exceptions currently require manual follow-up",
          "its certified workflows for shipment exceptions",
        ),
      }),
    ],
    [
      "fabricated customer",
      JSON.stringify({
        ...valid,
        summary: valid.summary.replace(
          "where exceptions currently require manual follow-up",
          "how its clients at NASA handle shipment exceptions",
        ),
      }),
    ],
    [
      "unsupported numerical outcome",
      JSON.stringify({
        ...valid,
        summary: valid.summary.replace("require manual follow-up", "decreased by 40%"),
      }),
    ],
    [
      "guaranteed outcome",
      JSON.stringify({
        ...valid,
        summary: valid.summary.replace(
          "fits the workflow you want to automate",
          "guarantees better exception handling",
        ),
      }),
    ],
    [
      "unqualified outcome claim",
      JSON.stringify({
        ...valid,
        summary: valid.summary.replace(
          "the sponsor’s offering fits",
          "the sponsor reduces overhead for",
        ),
      }),
    ],
    [
      "third-person phrasing",
      JSON.stringify({ ...valid, summary: valid.summary.replaceAll("your", "the attendee’s") }),
    ],
    [
      "third-person phrasing mixed with second person",
      JSON.stringify({ ...valid, summary: valid.summary.replace("your team", "the attendee") }),
    ],
    [
      "invented delivery method",
      JSON.stringify({
        ...valid,
        summary: valid.summary.replace(
          "the sponsor’s offering",
          "the sponsor’s Kubernetes deployment",
        ),
      }),
    ],
    [
      "invented product",
      JSON.stringify({
        ...valid,
        summary: valid.summary.replace(
          "the sponsor’s offering fits",
          "the sponsor’s proprietary exception-routing engine fits",
        ),
      }),
    ],
    [
      "invented dashboard",
      JSON.stringify({
        ...valid,
        summary: valid.summary.replace(
          "the sponsor’s offering fits",
          "its shipment-tracking dashboard fits",
        ),
      }),
    ],
    ["extra unverified claim", JSON.stringify({ ...valid, claimedCustomer: "NASA" })],
    ["abstention", JSON.stringify({ priorityId: null, capabilityId: null, summary: null })],
  ])("falls back for %s", async (_description, content) => {
    openai.mockImplementationOnce(async () => reply(content));
    expect(await createExplanationGenerator()(context)).toEqual(fallback);
  });

  it.each([
    [
      "a1",
      "s1",
      "Cloud infrastructure could be relevant to your goal of scaling without increasing operational overhead. You could evaluate whether the sponsor’s unified cloud platform fits the way your team manages infrastructure as it grows.",
    ],
    [
      "a8",
      "s5",
      "Workflow automation may be relevant to your need to automate shipment exception handling. You could assess whether the sponsor’s adaptive workflows fit how your team coordinates the steps involved in handling shipment exceptions.",
    ],
  ])(
    "accepts approved descriptions and faithful paraphrases for %s and %s",
    async (attendeeId, sponsorId, summary) => {
      const attendee = attendees.find(({ id }) => id === attendeeId)!;
      const sponsor = sponsors.find(({ id }) => id === sponsorId)!;
      const pairEvidence = buildExplanationEvidence(attendee, sponsor);
      const pairFallback = fallbackExplanation(attendeeId, sponsorId, pairEvidence);
      openai.mockImplementationOnce(async () => reply(JSON.stringify({ ...valid, summary })));
      expect(
        await createExplanationGenerator()({ evidence: pairEvidence, fallback: pairFallback }),
      ).toMatchObject({
        source: "llm",
        summary,
        evidenceIds: ["attendee-need-1", "sponsor-capability-1"],
      });
    },
  );

  // Human-reviewable fixed fixtures complement the live Stackline and Relayworks examples.
  it.each([
    [
      "a2",
      "s4",
      "attendee-need-1",
      "Unify fragmented clinical data.",
      "sponsor-capability-2",
      "Data integration",
      "Data integration may be relevant to your need to bring fragmented clinical data together across teams. Comparing the offering with your existing data sources could help you assess whether it fits the integration work you need to do.",
    ],
    [
      "a8",
      "s2",
      "attendee-interest-2",
      "Data platforms",
      "sponsor-capability-2",
      "Data platforms",
      "Data platforms may be relevant to the technology area your team wants to explore. Comparing the sponsor’s offering with your existing data environment could help you decide whether it fits the way your team works with data.",
    ],
  ])(
    "returns fixture-backed evidence for %s and %s",
    async (attendeeId, sponsorId, priorityId, priority, capabilityId, capability, summary) => {
      openai.mockImplementationOnce(async () =>
        reply(JSON.stringify({ priorityId, capabilityId, summary })),
      );
      expect(await explainDisplayedMatch(attendeeId, sponsorId)).toMatchObject({
        state: "success",
        data: {
          source: "llm",
          summary,
          matchedNeeds: [{ evidenceId: priorityId, text: priority }],
          relevantCapabilities: [{ evidenceId: capabilityId, text: capability }],
        },
      });
    },
  );

  it("links the fallback to a concrete business need when the capability shares relevant language", () => {
    expect(fallback.evidenceIds).toEqual(["attendee-need-1", "sponsor-capability-1"]);
    expect(fallback.summary).toContain("may be relevant");
    expect(fallback.summary).toContain("Automate shipment exception handling");
    expect(fallback.summary).toContain("Workflow automation");
    expect(fallback.summary).not.toMatch(/^Ask how/);
  });

  it("falls back when credentials are missing without an OpenAI call", async () => {
    vi.stubEnv("OPENAI_API_KEY", undefined);
    expect(await createExplanationGenerator()(context)).toEqual(fallback);
    expect(openai).not.toHaveBeenCalled();
  });

  it("keeps the fallback if OpenAI truncates the completion", async () => {
    openai.mockImplementationOnce(async () =>
      Response.json({
        choices: [{ finish_reason: "length", message: { content: JSON.stringify(valid) } }],
      }),
    );
    expect(await createExplanationGenerator()(context)).toEqual(fallback);
  });

  it("falls back on timeouts", async () => {
    vi.stubEnv("MATCH_EXPLANATION_TIMEOUT_MS", "5");
    openai.mockImplementationOnce(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
        }),
    );
    expect(await createExplanationGenerator()(context)).toEqual(fallback);
    expect(openai.mock.calls[0]?.[1].signal?.aborted).toBe(true);
  });

  it("falls back on rate limiting and allows a later successful request", async () => {
    openai.mockImplementationOnce(async () => new Response(null, { status: 429 }));
    const generate = createExplanationGenerator();
    expect(await generate(context)).toEqual(fallback);
    expect(await generate(context)).toMatchObject({ source: "llm" });
    expect(openai).toHaveBeenCalledTimes(2);
  });

  it("deduplicates pending calls and caches successes only for unchanged evidence", async () => {
    const generate = createExplanationGenerator();
    const results = await Promise.all([generate(context), generate(context)]);
    expect(results[0]).toBe(results[1]);
    expect(await generate(context)).toBe(results[0]);
    expect(openai).toHaveBeenCalledTimes(1);
    const updated = { ...evidence, sponsorDescription: evidence.sponsorDescription + " Updated." };
    expect(await generate({ ...context, evidence: updated })).toMatchObject({ source: "llm" });
    expect(openai).toHaveBeenCalledTimes(2);
  });

  it("does not request explanations for unplaced or unknown pairs", async () => {
    expect(await explainDisplayedMatch("a8", "s3")).toMatchObject({
      state: "error",
      code: "NOT_FOUND",
    });
    expect(await explainDisplayedMatch("unknown", "s5")).toMatchObject({
      state: "error",
      code: "NOT_FOUND",
    });
    expect(openai).not.toHaveBeenCalled();
  });

  it("keeps the Demo B placements and consent independent of model success or failure", async () => {
    const before = await Promise.all([
      sponsorServices.getSponsorRecommendations("a8"),
      sponsorServices.getFeaturedPlatinumSponsor("a8"),
    ]);
    openai.mockImplementationOnce(async () => new Response(null, { status: 503 }));
    const failed = await explainDisplayedMatch("a8", "s5");
    expect(failed).toMatchObject({ state: "success", data: { source: "deterministic-fallback" } });
    expect(await explainDisplayedMatch("a8", "s5")).toMatchObject({
      state: "success",
      mode: "live",
      data: { source: "llm" },
    });
    expect(
      await Promise.all([
        sponsorServices.getSponsorRecommendations("a8"),
        sponsorServices.getFeaturedPlatinumSponsor("a8"),
      ]),
    ).toEqual(before);
    const store = createIntroductionStore();
    store.setAttendeeId("a8");
    expect(
      await store.services.requestIntroduction("a8", "s5", {
        sponsorId: "s5",
        authorized: true,
        fields: { name: "", email: "", role: "", company: "" },
      }),
    ).toMatchObject({ state: "denied" });
    expect(store.getSnapshot().history).toEqual([]);
  });
});

describe("Grounded sponsor opportunities", () => {
  const stacklineEvidence = buildExplanationEvidence(attendees[0]!, sponsors[0]!);
  const opportunity = {
    evidence: stacklineEvidence,
    fallback: fallbackOpportunity(stacklineEvidence),
  };
  const selection = {
    priorityId: "attendee-need-1",
    capabilityId: "sponsor-capability-1",
    summary:
      "The attendee wants to scale cloud infrastructure without raising operational overhead. A conversation could help your team assess how your cloud infrastructure capabilities fit those scaling requirements.",
  };
  const generate = () => createExplanationGenerator<OpportunityExplanation>("sponsor");

  it("validates structured output, sends only evidence and reuses one successful completion", async () => {
    openai.mockImplementation(async () => reply(JSON.stringify(selection)));
    const explain = generate();
    const results = await Promise.all([explain(opportunity), explain(opportunity)]);
    expect(results[0]).toEqual(results[1]);
    expect(results[0]).toMatchObject({
      source: "llm",
      summary: selection.summary,
      matchedNeeds: [{ evidenceId: "attendee-need-1", text: attendees[0]!.needs[0] }],
      relevantCapabilities: [{ evidenceId: "sponsor-capability-1", text: "Cloud infrastructure" }],
    });
    expect((await explain(opportunity)).source).toBe("llm");
    expect(openai).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(openai.mock.calls[0]![1].body));
    expect(JSON.parse(body.messages[1].content)).toEqual(stacklineEvidence);
    expect(body.messages[1].content).not.toMatch(
      /Alex Morgan|Northstar|VP of Engineering|@|request-|consent|Platinum/i,
    );
  });

  it.each([
    { ...selection, capabilityId: "sponsor-capability-8" },
    {
      ...selection,
      summary:
        "The attendee has a budget for cloud infrastructure and could choose your team to scale their infrastructure.",
    },
    {
      ...selection,
      summary:
        "To scale cloud infrastructure, the attendee could explore how your Kubernetes platform handles operational overhead.",
    },
    {
      ...selection,
      summary:
        "Alex Morgan wants to scale cloud infrastructure, and your team could discuss operational overhead.",
    },
    {
      ...selection,
      summary:
        "The attendee wants to scale cloud infrastructure, and your team could explain how it cuts costs by 40%.",
    },
  ])("uses fallback for unusable output %#", async (invalid) => {
    openai.mockImplementation(async () => reply(JSON.stringify(invalid)));
    expect(await generate()(opportunity)).toEqual(opportunity.fallback);
  });

  it("rejects non-fixture evidence without calling OpenAI", async () => {
    expect(
      await explainSyntheticOpportunity({
        ...stacklineEvidence,
        sponsorDescription: "Invented product",
      }),
    ).toMatchObject({ state: "denied", code: "INVALID_EVIDENCE" });
    expect(openai).not.toHaveBeenCalled();
  });

  it("keeps fallback for API error, timeout, and missing credentials", async () => {
    const explain = generate();
    openai.mockResolvedValueOnce(new Response(null, { status: 429 }));
    expect(await explain(opportunity)).toEqual(opportunity.fallback);
    vi.stubEnv("MATCH_EXPLANATION_TIMEOUT_MS", "10");
    openai.mockImplementationOnce(async (_url, init) => {
      const signal = init.signal!;
      return new Promise((_resolve, reject) =>
        signal.addEventListener("abort", () => reject(signal.reason), { once: true }),
      );
    });
    expect(await explain(opportunity)).toEqual(opportunity.fallback);
    vi.stubEnv("OPENAI_API_KEY", undefined);
    expect(await explain(opportunity)).toEqual(opportunity.fallback);
    expect(openai).toHaveBeenCalledTimes(2);
  });
});
