import type { Attendee, Sponsor } from "./types.ts";

export const EMBEDDING_SCHEMA_VERSION = 1;
export const EMBEDDING_MODEL = "text-embedding-3-small";
export const EMBEDDING_DIMENSIONS = 1536;

export function sponsorEmbeddingText(sponsor: Sponsor): string {
  return [
    `Product description: ${sponsor.description}`,
    `Product capabilities: ${sponsor.capabilities.join("; ")}`,
    `Target roles: ${sponsor.targetRoles.join("; ")}`,
    `Industries: ${sponsor.industries.join("; ")}`,
  ].join("\n");
}

export function attendeeEmbeddingText(attendee: Attendee): string {
  return [
    `Technology interests: ${attendee.interests.join("; ")}`,
    `Business problems: ${attendee.needs.join("; ")}`,
    `Role: ${attendee.role}`,
    `Industry: ${attendee.industry}`,
  ].join("\n");
}

export function embeddingInputs(attendees: readonly Attendee[], sponsors: readonly Sponsor[]) {
  return [
    ...sponsors.map((sponsor) => ({ id: sponsor.id, text: sponsorEmbeddingText(sponsor) })),
    ...attendees.map((attendee) => ({ id: attendee.id, text: attendeeEmbeddingText(attendee) })),
  ].sort((a, b) => compareIds(a.id, b.id));
}

export function compareIds(a: string, b: string): number {
  return a < b ? -1 : Number(a > b);
}

// FNV-1a 64 over UTF-8. This is a change detector, not a security hash.
export function textFingerprint(text: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, "0");
}
