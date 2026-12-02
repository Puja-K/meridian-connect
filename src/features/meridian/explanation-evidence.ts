import type { Attendee, ExplanationEvidence, MatchExplanation, Sponsor } from "./types";

// Bump when the model, prompt, or output rules change so mounted clients can use a new query key.
export const EXPLANATION_REVISION = "2";

export interface MatchEvidence {
  attendeePriorities: ExplanationEvidence[];
  sponsorCapabilities: ExplanationEvidence[];
  sponsorDescription: string;
}
export interface ExplanationContext {
  evidence: MatchEvidence;
  fallback: MatchExplanation;
}

// Keep the allowlist explicit. Only this evidence object is sent to OpenAI.
export function buildExplanationEvidence(attendee: Attendee, sponsor: Sponsor): MatchEvidence {
  return {
    attendeePriorities: [
      ...attendee.needs.map((text, index) => ({ evidenceId: `attendee-need-${index + 1}`, text })),
      ...attendee.interests.map((text, index) => ({
        evidenceId: `attendee-interest-${index + 1}`,
        text,
      })),
    ],
    sponsorCapabilities: sponsor.capabilities.map((text, index) => ({
      evidenceId: `sponsor-capability-${index + 1}`,
      text,
    })),
    sponsorDescription: sponsor.description,
  };
}

// Keep summary text verifiable end-to-end, including any words outside the evidence quotes.
export function summaryFromEvidence(
  priority: ExplanationEvidence,
  capability: ExplanationEvidence,
): string {
  return `Ask how the sponsor’s “${capability.text}” capability could support this priority: “${priority.text}”`;
}

export function fallbackExplanation(
  attendeeId: string,
  sponsorId: string,
  { attendeePriorities, sponsorCapabilities }: MatchEvidence,
): MatchExplanation {
  const overlap = attendeePriorities.find((priority) =>
    sponsorCapabilities.some((capability) => capability.text === priority.text),
  );
  const priority = overlap ?? attendeePriorities[0];
  const capability =
    sponsorCapabilities.find((item) => item.text === overlap?.text) ?? sponsorCapabilities[0];
  const matchedNeeds = priority ? [priority] : [];
  const relevantCapabilities = capability ? [capability] : [];
  return {
    attendeeId,
    sponsorId,
    summary:
      priority && capability
        ? overlap
          ? `Your profile and the sponsor’s approved capabilities both list “${overlap.text}”.`
          : `Your profile lists “${priority.text}”. The sponsor lists “${capability.text}” among its approved capabilities.`
        : "Review the approved sponsor profile and ask which capabilities address your priorities.",
    matchedNeeds,
    relevantCapabilities,
    evidenceIds: [...matchedNeeds, ...relevantCapabilities].map(({ evidenceId }) => evidenceId),
    source: "deterministic-fallback",
  };
}
