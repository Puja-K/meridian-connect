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
export interface Introduction {
  id: string;
  attendeeId: string;
  sponsorId: string;
  status: "requested" | "accepted" | "revoked";
  requestedAt: string;
  sharedFields: ContactFields;
  synthetic: boolean;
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
