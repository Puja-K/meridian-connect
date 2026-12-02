import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attendees, sponsors } from "@/features/meridian/data";
import { createIntroductionStore } from "@/features/meridian/introduction-store";
import {
  buildExplanationEvidence,
  fallbackExplanation,
} from "@/features/meridian/explanation-evidence";
import {
  createExplanationGenerator,
  explainDisplayedMatch,
} from "@/features/meridian/explanation.server";
import { sponsorServices } from "@/features/meridian/services";

const jamie = attendees.find(({ id }) => id === "a8")!;
const relayworks = sponsors.find(({ id }) => id === "s5")!;
const evidence = buildExplanationEvidence(jamie, relayworks);
const fallback = fallbackExplanation(jamie.id, relayworks.id, evidence);
const context = { evidence, fallback };
const valid = {
  priorityId: "attendee-need-1",
  capabilityId: "sponsor-capability-1",
  summary:
    "Ask how the sponsor’s “Workflow automation” capability could support this priority: “Automate shipment exception handling.”",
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
      "unsupported capability in prose",
      JSON.stringify({
        ...valid,
        summary: valid.summary.replace("Workflow automation", "AI fraud detection"),
      }),
    ],
    [
      "valid citations with fabricated certification, customer and outcome",
      JSON.stringify({
        ...valid,
        summary:
          "Relayworks is ISO 27001 certified, serves NASA, and guarantees a 40% cost reduction.",
      }),
    ],
    ["extra unverified claim", JSON.stringify({ ...valid, claimedCustomer: "NASA" })],
    ["abstention", JSON.stringify({ priorityId: null, capabilityId: null, summary: null })],
  ])("falls back for %s", async (_description, content) => {
    openai.mockImplementationOnce(async () => reply(content));
    expect(await createExplanationGenerator()(context)).toEqual(fallback);
  });

  // Fixed examples for a concrete business need and a featured sponsor's exact interest overlap.
  it.each([
    [
      "a2",
      "s4",
      "attendee-need-1",
      "Unify fragmented clinical data.",
      "sponsor-capability-2",
      "Data integration",
    ],
    ["a8", "s2", "attendee-interest-2", "Data platforms", "sponsor-capability-2", "Data platforms"],
  ])(
    "returns fixture-backed evidence for %s and %s",
    async (attendeeId, sponsorId, priorityId, priority, capabilityId, capability) => {
      const response = {
        priorityId,
        capabilityId,
        summary: `Ask how the sponsor’s “${capability}” capability could support this priority: “${priority}”`,
      };
      openai.mockImplementationOnce(async () => reply(JSON.stringify(response)));
      expect(await explainDisplayedMatch(attendeeId, sponsorId)).toMatchObject({
        state: "success",
        data: {
          source: "llm",
          summary: response.summary,
          matchedNeeds: [{ evidenceId: priorityId, text: priority }],
          relevantCapabilities: [{ evidenceId: capabilityId, text: capability }],
        },
      });
    },
  );

  it("falls back when credentials are missing without a openai call", async () => {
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
