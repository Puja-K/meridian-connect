import { attendees, sponsors } from "./data";
import { embeddingInputs, textFingerprint } from "./embedding-profiles";
import {
  buildExplanationEvidence,
  fallbackExplanation,
  type ExplanationContext,
} from "./explanation-evidence";
import { rankSponsors, validateEmbeddingFixture, type ScoredSponsor } from "./matching";
import type { Attendee, Recommendation, SponsorServices, ServiceResult } from "./types";
const preview = <T>(data: T): ServiceResult<T> => ({
  state: "success",
  data,
  mode: "synthetic-preview",
});
type Placements = { organic: Recommendation[]; featured: Recommendation | null };
let vectors: Promise<ReturnType<typeof validateEmbeddingFixture>> | undefined;
const cachedPlacements = new Map<string, Promise<ServiceResult<Placements>>>();

export function getExplanationEvidenceVersion(attendeeId: string, sponsorId: string) {
  const attendee = attendees.find(({ id }) => id === attendeeId);
  const sponsor = sponsors.find(({ id }) => id === sponsorId);
  if (!attendee || sponsor?.approvalStatus !== "approved") return undefined;
  return textFingerprint(JSON.stringify(buildExplanationEvidence(attendee, sponsor)));
}

async function getPlacements(attendeeId: string): Promise<ServiceResult<Placements>> {
  const attendee = attendees.find(({ id }) => id === attendeeId);
  if (!attendee) return { state: "error", code: "NOT_FOUND", message: "Attendee not found." };
  const cached = cachedPlacements.get(attendeeId);
  if (cached) return cached;

  const pending = calculatePlacements(attendee);
  cachedPlacements.set(attendeeId, pending);
  return pending;
}

async function calculatePlacements(attendee: Attendee): Promise<ServiceResult<Placements>> {
  try {
    vectors ??= import("./embeddings.json").then(({ default: fixture }) =>
      validateEmbeddingFixture(fixture, embeddingInputs(attendees, sponsors)),
    );
    const { organic, featured } = rankSponsors(attendee.id, sponsors, await vectors);
    const explain = (score: ScoredSponsor): Recommendation => {
      const sponsor = sponsors.find(({ id }) => id === score.sponsorId)!;
      const evidence = buildExplanationEvidence(attendee, sponsor);
      return { ...score, explanation: fallbackExplanation(attendee.id, sponsor.id, evidence) };
    };
    return {
      state: "success",
      mode: "semantic",
      data: { organic: organic.map(explain), featured: featured ? explain(featured) : null },
    };
  } catch {
    return {
      state: "error",
      code: "EMBEDDINGS_UNAVAILABLE",
      message: "Personalized recommendations are unavailable.",
    };
  }
}

export async function getExplanationContext(
  attendeeId: string,
  sponsorId: string,
): Promise<ServiceResult<ExplanationContext>> {
  const result = await getPlacements(attendeeId);
  if (result.state !== "success") return result;
  const { organic, featured } = result.data;
  const displayed =
    organic.some((match) => match.sponsorId === sponsorId) || featured?.sponsorId === sponsorId;
  const attendee = attendees.find(({ id }) => id === attendeeId);
  const sponsor = sponsors.find(({ id }) => id === sponsorId);
  if (!displayed || !attendee || sponsor?.approvalStatus !== "approved") {
    return {
      state: "error",
      code: "NOT_FOUND",
      message: "This sponsor is not a displayed recommendation.",
    };
  }
  const evidence = buildExplanationEvidence(attendee, sponsor);
  return preview({ evidence, fallback: fallbackExplanation(attendeeId, sponsorId, evidence) });
}

export const sponsorServices: Pick<
  SponsorServices,
  "getSponsorRecommendations" | "getFeaturedPlatinumSponsor" | "generateMatchExplanation"
> = {
  async getSponsorRecommendations(attendeeId) {
    const result = await getPlacements(attendeeId);
    return result.state === "success"
      ? { ...result, data: structuredClone(result.data.organic) }
      : result;
  },
  async getFeaturedPlatinumSponsor(attendeeId) {
    const result = await getPlacements(attendeeId);
    if (result.state !== "success") return result;
    const { featured } = result.data;
    return { ...result, data: structuredClone(featured) };
  },
  async generateMatchExplanation(attendeeId, sponsorId) {
    const context = await getExplanationContext(attendeeId, sponsorId);
    if (context.state !== "success") return context;
    try {
      const { explainMatchOnServer } = await import("./explanation.functions");
      const result = await explainMatchOnServer({ data: { attendeeId, sponsorId } });
      return result.state === "success"
        ? { ...result, data: { ...result.data, attendeeId, sponsorId } }
        : result;
    } catch {
      return preview(context.data.fallback);
    }
  },
};
