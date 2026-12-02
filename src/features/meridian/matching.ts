import { z } from "zod";
import {
  compareIds,
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  EMBEDDING_SCHEMA_VERSION,
  textFingerprint,
} from "./embedding-profiles.ts";
import type { Sponsor } from "./types.ts";

// Fixed prototype floor on raw cosine similarity. Apply only after organic ranking.
export const MIN_FEATURED_SIMILARITY = 0.5;

export interface ScoredSponsor {
  sponsorId: string;
  similarity: number;
}

const fixtureSchema = z.object({
  schemaVersion: z.literal(EMBEDDING_SCHEMA_VERSION),
  model: z.literal(EMBEDDING_MODEL),
  dimensions: z.literal(EMBEDDING_DIMENSIONS),
  profiles: z.array(
    z.object({ id: z.string(), fingerprint: z.string(), vector: z.array(z.number()) }),
  ),
});

function vectorNorm(vector: readonly number[]): number {
  return Math.hypot(...vector);
}

export function validateEmbeddingFixture(
  fixture: unknown,
  inputs: readonly { id: string; text: string }[],
): ReadonlyMap<string, readonly number[]> {
  if (fixture == null) throw new Error("Precomputed embeddings are missing.");
  const parsed = fixtureSchema.safeParse(fixture);
  if (!parsed.success) throw new Error("The embedding fixture has an invalid format or model.");

  const profiles = new Map(parsed.data.profiles.map((profile) => [profile.id, profile]));
  if (profiles.size !== parsed.data.profiles.length) {
    throw new Error("Duplicate profile IDs in the embedding fixture.");
  }
  const vectors = new Map<string, readonly number[]>();
  for (const { id, text } of inputs) {
    const profile = profiles.get(id);
    if (!profile) throw new Error(`Missing embedding for profile ${id}.`);
    if (profile.fingerprint !== textFingerprint(text)) {
      throw new Error(`Stale embedding for profile ${id}.`);
    }
    if (
      profile.vector.length !== EMBEDDING_DIMENSIONS ||
      !profile.vector.some((value) => value !== 0) ||
      !Number.isFinite(vectorNorm(profile.vector))
    ) {
      throw new Error(`Invalid embedding vector for profile ${id}.`);
    }
    vectors.set(id, profile.vector);
  }
  if (profiles.size !== vectors.size)
    throw new Error("Unexpected profiles in the embedding fixture.");
  return vectors;
}

export function cosineSimilarity(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || !a.length) {
    throw new Error("Cosine similarity requires equal, nonempty vector dimensions.");
  }
  const aNorm = vectorNorm(a);
  const bNorm = vectorNorm(b);
  if (!Number.isFinite(aNorm) || !Number.isFinite(bNorm) || aNorm === 0 || bNorm === 0) {
    throw new Error("Cosine similarity requires finite, nonzero vectors.");
  }
  const similarity = a.reduce(
    (dot, value, index) => dot + (value / aNorm) * (b[index]! / bNorm),
    0,
  );
  return Math.max(-1, Math.min(1, similarity));
}

export function rankSponsors(
  attendeeId: string,
  sponsors: readonly Sponsor[],
  vectors: ReadonlyMap<string, readonly number[]>,
) {
  function vectorFor(id: string) {
    const vector = vectors.get(id);
    if (!vector) throw new Error(`Missing embedding for profile ${id}.`);
    return vector;
  }

  const attendeeVector = vectorFor(attendeeId);
  const ranked = sponsors
    .filter((sponsor) => sponsor.approvalStatus === "approved")
    .map((sponsor) => ({
      sponsor,
      score: {
        sponsorId: sponsor.id,
        similarity: cosineSimilarity(attendeeVector, vectorFor(sponsor.id)),
      },
    }))
    .sort(
      (a, b) =>
        b.score.similarity - a.score.similarity || compareIds(a.score.sponsorId, b.score.sponsorId),
    );
  const organic = ranked.slice(0, 3).map(({ score }) => score);
  const featured = ranked
    .slice(3)
    .find(
      ({ sponsor, score }) =>
        sponsor.tier === "Platinum" &&
        sponsor.featuredEligible === true &&
        score.similarity >= MIN_FEATURED_SIMILARITY,
    );
  return { organic, featured: featured?.score ?? null, ranked: ranked.map(({ score }) => score) };
}
