import { attendees, sponsors, previewHistory } from "./data";
import { embeddingInputs } from "./embedding-profiles";
import { rankSponsors, validateEmbeddingFixture, type ScoredSponsor } from "./matching";
import type { Attendee, Recommendation, SponsorServices, ServiceResult } from "./types";
const unavailable = <T>(): ServiceResult<T> => ({
  state: "error",
  code: "NOT_CONNECTED",
  message:
    "The introduction service is not connected. No request was saved and no contact details were shared.",
});
const preview = <T>(data: T): ServiceResult<T> => ({
  state: "success",
  data,
  mode: "synthetic-preview",
});
type Placements = { organic: Recommendation[]; featured: Recommendation | null };
let vectors: Promise<ReturnType<typeof validateEmbeddingFixture>> | undefined;
const cachedPlacements = new Map<string, Promise<ServiceResult<Placements>>>();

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
      const overlapping = sponsor.capabilities.filter((capability) =>
        attendee.interests.includes(capability),
      );
      const explanation = overlapping.length
        ? `Declared interests and approved capabilities overlap in ${overlapping.join(", ")}.`
        : `The ranking compares your profile with ${sponsor.name}’s approved capabilities, including ${sponsor.capabilities.join(", ")}.`;
      return { ...score, explanation };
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

export const sponsorServices: SponsorServices = {
  async getSponsorRecommendations(attendeeId) {
    const result = await getPlacements(attendeeId);
    return result.state === "success"
      ? { ...result, data: result.data.organic.map((match) => ({ ...match })) }
      : result;
  },
  async getFeaturedPlatinumSponsor(attendeeId) {
    const result = await getPlacements(attendeeId);
    if (result.state !== "success") return result;
    const { featured } = result.data;
    return { ...result, data: featured ? { ...featured } : null };
  },
  async generateMatchExplanation(attendeeId, sponsorId) {
    const result = await getPlacements(attendeeId);
    if (result.state !== "success") return result;
    const { organic, featured } = result.data;
    const match =
      organic.find((r) => r.sponsorId === sponsorId) ??
      (featured?.sponsorId === sponsorId ? featured : null);
    return match
      ? preview({
          attendeeId,
          sponsorId,
          text: match.explanation,
          source: "synthetic-preview" as const,
        })
      : { state: "error", code: "NOT_FOUND", message: "No preview explanation available." };
  },
  async requestIntroduction(attendeeId, sponsorId, consentInput) {
    if (!consentInput.authorized || consentInput.sponsorId !== sponsorId)
      return {
        state: "denied",
        code: "CONSENT_REQUIRED",
        message: "Explicit authorization for this sponsor is required.",
      };
    if (
      !attendees.some((a) => a.id === attendeeId) ||
      !sponsors.some((s) => s.id === sponsorId && s.approvalStatus === "approved")
    )
      return {
        state: "denied",
        code: "INELIGIBLE",
        message: "This attendee or sponsor is not eligible.",
      };
    return unavailable();
  },
  async revokeSponsorConsent() {
    return {
      state: "error",
      code: "NOT_CONNECTED",
      message: "The consent service is not connected. This synthetic record has not changed.",
    };
  },
  async getIntroductionHistory(attendeeId) {
    return preview(previewHistory(attendeeId));
  },
};
