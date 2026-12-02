export type SponsorTier = "Platinum" | "Gold" | "Silver";
export interface Attendee {
  id: string;
  name: string;
  email: string;
  role: string;
  company: string;
  industry: string;
  interests: string[];
  needs: string[];
}
export interface Sponsor {
  id: string;
  name: string;
  tagline: string;
  description: string;
  tier: SponsorTier;
  capabilities: string[];
  targetRoles: string[];
  industries: string[];
  approvalStatus: "approved" | "pending";
  featuredEligible: boolean;
  mark: "layers" | "network" | "shield" | "database" | "workflow" | "cloud";
}
export interface Recommendation {
  sponsorId: string;
  similarity: number;
  explanation: MatchExplanation;
}
export interface ExplanationEvidence {
  evidenceId: string;
  text: string;
}
export interface MatchExplanation {
  attendeeId: string;
  sponsorId: string;
  summary: string;
  matchedNeeds: ExplanationEvidence[];
  relevantCapabilities: ExplanationEvidence[];
  evidenceIds: string[];
  source: "llm" | "deterministic-fallback";
}
export interface ContactFields {
  name: string;
  email: string;
  role: string;
  company: string;
}
export interface ConsentInput {
  sponsorId: string;
  authorized: boolean;
  fields: ContactFields;
  authorization?: symbol | undefined;
}
export type SponsorDisposition =
  { disposition: "submitted" } | { disposition: "accepted" | "declined"; dispositionAt: string };
export type Introduction = SponsorDisposition & {
  id: string;
  attendeeId: string;
  sponsorId: string;
  consent: "active" | "revoked";
  requestedAt: string;
  sharedFields: ContactFields;
  synthetic: boolean;
};
export const sponsorRelevanceRatings = ["high", "somewhat", "low"] as const;
export type SponsorRelevanceRating = (typeof sponsorRelevanceRatings)[number];
export interface SponsorRelevanceFeedback {
  rating: SponsorRelevanceRating;
  ratedAt: string;
}
export type SponsorInboxRequest = SponsorDisposition & {
  id: string;
  requestedAt: string;
} & (
    | { consent: "revoked" }
    | {
        consent: "active";
        contact: ContactFields;
        opportunity: OpportunityExplanation;
        relevanceFeedback?: SponsorRelevanceFeedback | undefined;
      }
  );
export type OpportunityExplanation = Omit<MatchExplanation, "attendeeId" | "sponsorId">;

export function isActiveIntroduction(record: Introduction) {
  return record.consent === "active" && record.disposition !== "declined";
}

export function introductionStatus(
  record: { consent: Introduction["consent"] } & SponsorDisposition,
) {
  if (record.consent === "revoked") return "Consent revoked";
  if (record.disposition === "accepted") return "Accepted";
  if (record.disposition === "declined") return "Declined";
  return "Request submitted";
}
export type ServiceResult<T> =
  | {
      state: "success";
      data: T;
      mode: "synthetic-preview" | "synthetic-local" | "semantic" | "live";
    }
  | { state: "denied" | "error"; code: string; message: string };
export type UIState<T> = { state: "idle" } | { state: "loading" } | ServiceResult<T>;
export interface SponsorServices {
  getSponsorRecommendations(attendeeId: string): Promise<ServiceResult<Recommendation[]>>;
  getFeaturedPlatinumSponsor(attendeeId: string): Promise<ServiceResult<Recommendation | null>>;
  generateMatchExplanation(
    attendeeId: string,
    sponsorId: string,
  ): Promise<ServiceResult<MatchExplanation>>;
  requestIntroduction(
    attendeeId: string,
    sponsorId: string,
    consentInput: ConsentInput,
  ): Promise<ServiceResult<Introduction>>;
  revokeSponsorConsent(attendeeId: string, sponsorId: string): Promise<ServiceResult<Introduction>>;
  getIntroductionHistory(attendeeId: string): Promise<ServiceResult<Introduction[]>>;
}
