import { describe, it, expect } from "vitest";
import {
  attendees,
  sponsors,
  previewRecommendations,
  previewFeatured,
  previewHistory,
  contactFields,
} from "@/features/meridian/data";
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
  it("keeps one Platinum in the organic top three while featuring the other", () => {
    expect(previewRecommendations("a1").map((r) => r.sponsorId)).toEqual(["s1", "s3", "s4"]);
    expect(previewFeatured("a1")?.sponsorId).toBe("s2");
    expect(sponsors.find((s) => s.id === "s1")?.tier).toBe("Platinum");
  });
  it("does not order organic previews by sponsorship tier", () => {
    expect(previewRecommendations("a5").map((r) => r.sponsorId)).toEqual(["s6", "s1", "s3"]);
    expect(sponsors.find((s) => s.id === "s6")?.tier).toBe("Silver");
  });
  it("features only approved eligible Platinum sponsors outside the organic three, without duplicates", () => {
    for (const a of attendees) {
      const organic = previewRecommendations(a.id);
      expect(organic).toHaveLength(3);
      expect(new Set(organic.map((r) => r.sponsorId)).size).toBe(3);
      const featured = previewFeatured(a.id);
      if (featured) {
        expect(organic.some((r) => r.sponsorId === featured.sponsorId)).toBe(false);
        const sponsor = sponsors.find((s) => s.id === featured.sponsorId);
        expect(sponsor?.tier).toBe("Platinum");
        expect(sponsor?.featuredEligible).toBe(true);
        expect(sponsor?.approvalStatus).toBe("approved");
      }
    }
  });
  it("denies introduction without explicit sponsor authorization", async () => {
    const a = firstAttendee();
    const result = await sponsorServices.requestIntroduction(a.id, "s1", {
      sponsorId: "s1",
      authorized: false,
      fields: contactFields(a),
    });
    expect(result.state).toBe("denied");
  });
  it("denies authorization made for a different sponsor", async () => {
    const a = firstAttendee();
    const result = await sponsorServices.requestIntroduction(a.id, "s1", {
      sponsorId: "s2",
      authorized: true,
      fields: contactFields(a),
    });
    expect(result.state).toBe("denied");
  });
  it("never simulates a persisted introduction even when consent is checked", async () => {
    const a = firstAttendee();
    const before = previewHistory(a.id);
    const result = await sponsorServices.requestIntroduction(a.id, "s1", {
      sponsorId: "s1",
      authorized: true,
      fields: contactFields(a),
    });
    expect(result).toMatchObject({ state: "error", code: "NOT_CONNECTED" });
    expect(previewHistory(a.id)).toEqual(before);
  });
  it("does not pretend to revoke consent in the unconnected service", async () => {
    const before = previewHistory("a1");
    expect(await sponsorServices.revokeSponsorConsent("a1", "s5")).toMatchObject({
      state: "error",
      code: "NOT_CONNECTED",
    });
    expect(previewHistory("a1")).toEqual(before);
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
