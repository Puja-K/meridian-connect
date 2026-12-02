import type {
  Attendee,
  ExplanationEvidence,
  MatchExplanation,
  OpportunityExplanation,
  Sponsor,
} from "./types";

// Bump when the model, prompt, or output rules change so mounted clients can use a new query key.
export const EXPLANATION_REVISION = "4";
export const OPPORTUNITY_REVISION = "1";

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

// A lightweight overlap check for this fixture vocabulary, including forms such as automate and automation.
export function evidenceTerms(text: string): string[] {
  const words = text.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  return words.map((word) => word.slice(0, 5));
}

export function fallbackOpportunity(evidence: MatchEvidence): OpportunityExplanation {
  const { matchedNeeds, relevantCapabilities, evidenceIds, source } = fallbackExplanation(
    "",
    "",
    evidence,
  );
  const priority = matchedNeeds[0]?.text.replace(/[.!?]$/, "");
  const capability = relevantCapabilities[0]?.text;
  const summary =
    priority && capability
      ? `The attendee listed “${priority}” as a priority. A conversation could help your team assess whether your “${capability}” capability fits that need.`
      : "A conversation could help your team assess fit with the attendee’s stated priorities.";
  return { summary, matchedNeeds, relevantCapabilities, evidenceIds, source };
}

export function fallbackExplanation(
  attendeeId: string,
  sponsorId: string,
  { attendeePriorities, sponsorCapabilities }: MatchEvidence,
): MatchExplanation {
  let priority = attendeePriorities[0];
  let capability = sponsorCapabilities[0];
  let bestOverlap = 0;
  // Prefer a business need over an interest when both have a concrete capability overlap.
  for (const candidate of attendeePriorities) {
    if (bestOverlap > 0 && candidate.evidenceId.startsWith("attendee-interest-")) break;
    const terms = new Set(evidenceTerms(candidate.text));
    for (const approved of sponsorCapabilities) {
      const overlap = evidenceTerms(approved.text).filter((term) => terms.has(term)).length;
      if (overlap > bestOverlap) {
        bestOverlap = overlap;
        priority = candidate;
        capability = approved;
      }
    }
  }
  const matchedNeeds = priority ? [priority] : [];
  const relevantCapabilities = capability ? [capability] : [];
  let summary =
    "Review the approved sponsor profile and consider which capabilities fit your priorities.";
  if (priority && capability) {
    const objective = priority.text.replace(/[.!?]$/, "");
    summary =
      bestOverlap > 0
        ? `The sponsor’s “${capability.text}” capability may be relevant to your priority of “${objective}”. A conversation could help you assess whether its offering fits your requirements.`
        : `The sponsor lists “${capability.text}” as an approved capability. Its fit for your priority of “${objective}” would need to be assessed.`;
  }
  return {
    attendeeId,
    sponsorId,
    summary,
    matchedNeeds,
    relevantCapabilities,
    evidenceIds: [...matchedNeeds, ...relevantCapabilities].map(({ evidenceId }) => evidenceId),
    source: "deterministic-fallback",
  };
}
