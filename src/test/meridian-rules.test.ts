import { afterEach, describe, it, expect } from "vitest";
import { attendees, sponsors, contactFields } from "@/features/meridian/data";
import {
  attendeeEmbeddingText,
  embeddingInputs,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  EMBEDDING_SCHEMA_VERSION,
  textFingerprint,
} from "@/features/meridian/embedding-profiles";
import embeddings from "@/features/meridian/embeddings.json";
import {
  cosineSimilarity,
  MIN_FEATURED_SIMILARITY,
  rankSponsors,
  validateEmbeddingFixture,
} from "@/features/meridian/matching";
import relevance from "./meridian-relevance.json";
import {
  createIntroductionStore,
  INTRODUCTION_STORAGE_KEY,
} from "@/features/meridian/introduction-store";
import { sponsorServices } from "@/features/meridian/services";
function firstAttendee() {
  const attendee = attendees[0];
  if (!attendee) throw new Error("Expected demo attendee");
  return attendee;
}
describe("Synthetic product constraints", () => {
  it("provides 12 fictional attendees with .example contact addresses", () => {
    expect(attendees).toHaveLength(12);
    for (const a of attendees) {
      expect(a.email.endsWith(".example")).toBe(true);
      expect(a.interests.length).toBeGreaterThan(0);
      expect(a.needs.length).toBeGreaterThan(0);
    }
  });
  it("provides exactly 2 Platinum, 2 Gold, and 2 Silver sponsors", () => {
    expect(sponsors).toHaveLength(6);
    for (const tier of ["Platinum", "Gold", "Silver"])
      expect(sponsors.filter((s) => s.tier === tier)).toHaveLength(2);
  });
  afterEach(() => localStorage.removeItem(INTRODUCTION_STORAGE_KEY));

  it("denies introduction without explicit sponsor authorization", async () => {
    const a = firstAttendee();
    const store = createIntroductionStore();
    const result = await store.services.requestIntroduction(a.id, "s1", {
      sponsorId: "s1",
      authorized: false,
      fields: contactFields(a),
    });
    expect(result.state).toBe("denied");
  });
  it("denies authorization made for a different sponsor", async () => {
    const a = firstAttendee();
    const store = createIntroductionStore();
    const result = await store.services.requestIntroduction(a.id, "s1", {
      sponsorId: "s2",
      authorized: true,
      authorization: store.authorize("s2"),
      fields: contactFields(a),
    });
    expect(result.state).toBe("denied");
  });
  it("persists a synthetic introduction when valid consent is checked", async () => {
    const a = firstAttendee();
    const store = createIntroductionStore();
    const result = await store.services.requestIntroduction(a.id, "s1", {
      sponsorId: "s1",
      authorized: true,
      authorization: store.authorize("s1"),
      fields: contactFields(a),
    });
    expect(result).toMatchObject({
      state: "success",
      mode: "synthetic-local",
      data: { consent: "active", disposition: "submitted", synthetic: true },
    });
    expect(store.getSnapshot().history).toHaveLength(1);
  });
  it("does not revoke consent that was never granted", async () => {
    const store = createIntroductionStore();
    expect(await store.services.revokeSponsorConsent("a1", "s5")).toMatchObject({
      state: "denied",
      code: "NO_ACTIVE_CONSENT",
    });
    expect(store.getSnapshot().history).toEqual([]);
  });
  it("proposes exactly name, email, role, and company for sharing", () => {
    const a = firstAttendee();
    expect(contactFields(a)).toEqual({
      name: "Alex Morgan",
      email: "alex.morgan@northstar.example",
      role: "VP of Engineering",
      company: "Northstar Financial",
    });
  });
});

const inputs = embeddingInputs(attendees, sponsors);

describe("Precomputed OpenAI embeddings", () => {
  it("covers all 12 attendees and six sponsors with valid 1536-dimensional vectors", () => {
    expect(validateEmbeddingFixture(embeddings, inputs).size).toBe(18);
  });

  it("omits attendee contact fields while including declared interests and needs", () => {
    for (const attendee of attendees) {
      const input = attendeeEmbeddingText(attendee);
      for (const field of [attendee.name, attendee.email, attendee.company]) {
        expect(input).not.toContain(field);
      }
      for (const field of [
        ...attendee.interests,
        ...attendee.needs,
        attendee.role,
        attendee.industry,
      ]) {
        expect(input).toContain(field);
      }
    }
  });

  it("rejects stale vectors when the embedding text changes", () => {
    const changed = inputs.map((input) =>
      input.id === "a1" ? { ...input, text: input.text + "\nChanged need" } : input,
    );
    expect(() => validateEmbeddingFixture(embeddings, changed)).toThrow(
      "Stale embedding for profile a1",
    );
  });

  it("rejects missing fixtures, unknown models, schema versions, and dimensions", () => {
    expect(() => validateEmbeddingFixture(null, inputs)).toThrow("embeddings are missing");
    for (const change of [{ model: "another-model" }, { schemaVersion: 0 }, { dimensions: 2 }]) {
      expect(() => validateEmbeddingFixture({ ...embeddings, ...change }, inputs)).toThrow();
    }
  });

  it("rejects incomplete, duplicate or extra profile IDs", () => {
    const profiles = embeddings.profiles;
    for (const updated of [
      profiles.slice(1),
      [...profiles, profiles[0]],
      [...profiles, { ...profiles[0], id: "extra" }],
    ]) {
      expect(() =>
        validateEmbeddingFixture({ ...embeddings, profiles: updated }, inputs),
      ).toThrow();
    }
  });

  it("rejects bad vector lengths, nonfinite values and zero vectors", () => {
    const text = "Explicit fixture validation test input";
    for (const vector of [[1, 0], Array(EMBEDDING_DIMENSIONS).fill(0), [NaN], [Infinity]]) {
      const fixture = {
        schemaVersion: EMBEDDING_SCHEMA_VERSION,
        model: EMBEDDING_MODEL,
        dimensions: EMBEDDING_DIMENSIONS,
        profiles: [{ id: "test-profile", fingerprint: textFingerprint(text), vector }],
      };
      expect(() => validateEmbeddingFixture(fixture, [{ id: "test-profile", text }])).toThrow();
    }
  });

  it("recovers the manually labeled relevant sponsors in the organic top three", () => {
    const vectors = validateEmbeddingFixture(embeddings, inputs);
    for (const [attendeeId, labels] of Object.entries(relevance)) {
      const { organic } = rankSponsors(attendeeId, sponsors, vectors);
      expect(organic.map(({ sponsorId }) => sponsorId)).toEqual(
        expect.arrayContaining(Object.keys(labels)),
      );
    }
  });
});

describe("Matcher with deterministic test vectors", () => {
  // Small hand-authored vectors for arithmetic and placement tests only.
  const vectors = new Map([
    ["a1", [1, 0]],
    ["s1", [1, 0]],
    ["s2", [3, 4]],
    ["s3", [3, 1]],
    ["s4", [3, 1]],
    ["s5", [1, 2]],
    ["s6", [0, 1]],
  ]);

  it("computes known cosine similarities", () => {
    expect(cosineSimilarity([1, 0], [3, 4])).toBeCloseTo(0.6);
    expect(cosineSimilarity([1, 0], [0, 1])).toBe(0);
    expect(cosineSimilarity([1, 0], [-1, 0])).toBe(-1);
    expect(cosineSimilarity([1, 1], [2, 2])).toBeCloseTo(1);
  });

  it("rejects empty, mismatched, zero and nonfinite vectors", () => {
    expect(() => cosineSimilarity([], [])).toThrow();
    expect(() => cosineSimilarity([1, 0], [1])).toThrow();
    expect(() => cosineSimilarity([1, 0], [0, 0])).toThrow();
    expect(() => cosineSimilarity([1, 0], [Infinity, 0])).toThrow();
    expect(() => cosineSimilarity([NaN, 0], [1, 0])).toThrow();
  });

  it("sorts by similarity, breaks ties by ID, and keeps relevant Platinum organic", () => {
    const { organic, featured } = rankSponsors("a1", [...sponsors].reverse(), vectors);
    expect(organic.map(({ sponsorId }) => sponsorId)).toEqual(["s1", "s3", "s4"]);
    expect(organic[0]?.similarity).toBe(1);
    expect(featured?.sponsorId).toBe("s2");
    expect(organic.some(({ sponsorId }) => sponsorId === featured?.sponsorId)).toBe(false);
  });

  it("ignores tier and featured eligibility in the organic ranking", () => {
    const changed = sponsors.map((sponsor) => ({
      ...sponsor,
      tier: "Silver" as const,
      featuredEligible: !sponsor.featuredEligible,
    }));
    expect(rankSponsors("a1", changed, vectors).organic).toEqual(
      rankSponsors("a1", sponsors, vectors).organic,
    );
    expect(rankSponsors("a1", changed, vectors).featured).toBeNull();
  });

  it("excludes unapproved sponsors from all placements", () => {
    const changed = sponsors.map((sponsor) =>
      sponsor.tier === "Platinum" ? { ...sponsor, approvalStatus: "pending" as const } : sponsor,
    );
    const { ranked, featured } = rankSponsors("a1", changed, vectors);
    expect(ranked.map(({ sponsorId }) => sponsorId)).toEqual(["s3", "s4", "s5", "s6"]);
    expect(featured).toBeNull();
  });

  it("chooses the highest-scoring eligible Platinum outside the top three", () => {
    const changed = sponsors.map((sponsor) =>
      sponsor.id === "s5"
        ? { ...sponsor, tier: "Platinum" as const, featuredEligible: true }
        : sponsor,
    );
    const changedVectors = new Map(vectors).set("s5", [3, 5]);
    expect(rankSponsors("a1", changed, changedVectors).featured?.sponsorId).toBe("s2");
    const ineligible = changed.map((sponsor) =>
      sponsor.id === "s2" ? { ...sponsor, featuredEligible: false } : sponsor,
    );
    expect(rankSponsors("a1", ineligible, changedVectors).featured?.sponsorId).toBe("s5");
  });

  it("returns no featured sponsor when the only candidate falls below the minimum", () => {
    const lowRelevance = new Map(vectors).set("s2", [1, 2]);
    expect(cosineSimilarity([1, 0], [1, 2])).toBeLessThan(MIN_FEATURED_SIMILARITY);
    expect(rankSponsors("a1", sponsors, lowRelevance).featured).toBeNull();
  });
});

describe("Semantic discovery services", () => {
  it("returns stable organic rankings and distinct featured placements for every attendee", async () => {
    for (const { id } of attendees) {
      const organic = await sponsorServices.getSponsorRecommendations(id);
      const featured = await sponsorServices.getFeaturedPlatinumSponsor(id);
      expect(await sponsorServices.getSponsorRecommendations(id)).toEqual(organic);
      expect(await sponsorServices.getFeaturedPlatinumSponsor(id)).toEqual(featured);
      expect(organic).toMatchObject({ state: "success", mode: "semantic" });
      expect(featured).toMatchObject({ state: "success", mode: "semantic" });
      if (organic.state !== "success" || featured.state !== "success")
        throw new Error("Expected placements");
      expect(organic.data).toHaveLength(3);
      expect(new Set(organic.data.map(({ sponsorId }) => sponsorId)).size).toBe(3);
      if (featured.data) {
        const { sponsorId, similarity } = featured.data;
        expect(organic.data.every((match) => match.sponsorId !== sponsorId)).toBe(true);
        expect(similarity).toBeGreaterThanOrEqual(MIN_FEATURED_SIMILARITY);
        expect(sponsors.find((sponsor) => sponsor.id === sponsorId)).toMatchObject({
          tier: "Platinum",
          approvalStatus: "approved",
          featuredEligible: true,
        });
      }
    }
  });

  it("returns the same not-found error across discovery reads for an unknown attendee", async () => {
    const results = await Promise.all([
      sponsorServices.getSponsorRecommendations("unknown"),
      sponsorServices.getFeaturedPlatinumSponsor("unknown"),
      sponsorServices.generateMatchExplanation("unknown", "s1"),
    ]);
    for (const result of results)
      expect(result).toMatchObject({ state: "error", code: "NOT_FOUND" });
  });

  it("labels the immediate recommendation explanation as a deterministic fallback", async () => {
    const organic = await sponsorServices.getSponsorRecommendations("a1");
    if (organic.state !== "success" || !organic.data[0])
      throw new Error("Expected a recommendation");
    const { sponsorId, explanation } = organic.data[0];
    expect(explanation).toMatchObject({
      attendeeId: "a1",
      sponsorId,
      source: "deterministic-fallback",
      evidenceIds: expect.any(Array),
    });
  });
});

it("preserves the Jamie Wilson Demo B organic scores and featured placement", async () => {
  const organic = await sponsorServices.getSponsorRecommendations("a8");
  const featured = await sponsorServices.getFeaturedPlatinumSponsor("a8");
  if (organic.state !== "success" || featured.state !== "success")
    throw new Error("Expected placements");

  expect(organic.data.map(({ sponsorId, similarity }) => [sponsorId, similarity])).toEqual([
    ["s5", expect.closeTo(0.675094, 6)],
    ["s4", expect.closeTo(0.583086, 6)],
    ["s1", expect.closeTo(0.541711, 6)],
  ]);
  expect(featured.data).toMatchObject({ sponsorId: "s2", similarity: expect.closeTo(0.51919, 6) });
});
