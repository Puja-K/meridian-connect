import {
  attendees,
  sponsors,
  previewRecommendations,
  previewFeatured,
  previewHistory,
} from "./data";
import type { SponsorServices, ServiceResult } from "./types";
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
// CODEX INTEGRATION BOUNDARY: Replace these preview reads and unavailable writes.
// This is not production consent enforcement, ranking, persistence, or messaging.
export const sponsorServices: SponsorServices = {
  async getSponsorRecommendations(attendeeId) {
    return attendees.some((a) => a.id === attendeeId)
      ? preview(previewRecommendations(attendeeId))
      : { state: "error", code: "NOT_FOUND", message: "Attendee not found." };
  },
  async getFeaturedPlatinumSponsor(attendeeId) {
    return preview(previewFeatured(attendeeId));
  },
  async generateMatchExplanation(attendeeId, sponsorId) {
    const match = [
      ...previewRecommendations(attendeeId),
      ...[previewFeatured(attendeeId)].filter((r) => r !== null),
    ].find((r) => r.sponsorId === sponsorId);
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
