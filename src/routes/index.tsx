import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Compass, ShieldCheck, SlidersHorizontal, Sparkles } from "lucide-react";
import { AttendeeProfile } from "@/features/meridian/attendee-profile";
import { useDemo } from "@/features/meridian/context";
import { sponsors, previewRecommendations, previewFeatured } from "@/features/meridian/data";
import { SponsorCard, FeaturedSponsor } from "@/features/meridian/sponsor-card";
import { IntroductionReview } from "@/features/meridian/introduction-review";
import { PageFooter } from "@/features/meridian/shell";
import { DirectoryView } from "@/features/meridian/directory";
import type { Sponsor } from "@/features/meridian/types";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Discover sponsors | Meridian Connect" },
      {
        name: "description",
        content:
          "Explore three curated organic sponsor previews and a separate featured Platinum sponsor at Meridian Technology Summit.",
      },
      { property: "og:title", content: "Discover sponsors | Meridian Connect" },
      {
        property: "og:description",
        content: "Find relevant technology connections using synthetic attendee profiles.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});
function Index() {
  const { attendee, enabled, resetVersion } = useDemo();
  return <Discovery key={`${attendee.id}-${enabled}-${resetVersion}`} />;
}
function Discovery() {
  const { attendee, enabled } = useDemo();
  const [selected, setSelected] = useState<Sponsor | null>(null);
  const organic = previewRecommendations(attendee.id);
  const featured = previewFeatured(attendee.id);
  const featuredSponsor = sponsors.find((s) => s.id === featured?.sponsorId);
  if (!enabled)
    return (
      <>
        <div className="notice mb-6">
          Personalized discovery is off. Browse all sponsors in the non-personalized directory.
        </div>
        <DirectoryView />
      </>
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <Compass size={14} />
            DISCOVER SPONSORS
          </div>
          <h1 className="page-title">Find your next connection.</h1>
          <p className="page-subtitle">
            The right conversations start with the right people. Meet sponsors aligned with your
            goals.
          </p>
        </div>
      </div>
      <AttendeeProfile />
      <section aria-label="Organic sponsor recommendations">
        <div className="recommendation-heading">
          <div>
            <h2 className="section-title">
              Recommended for you{" "}
              <span className="text-muted-foreground font-normal text-sm ml-2">
                {organic.length}
              </span>
            </h2>
            <div className="section-note">
              Curated previews based on your interests and business needs.
            </div>
          </div>
          <span className="relevance-note">
            <SlidersHorizontal size={13} />
            Relevance first. Sponsorship independent.
          </span>
        </div>
        <div className="sponsor-grid">
          {organic.map((r, index) => {
            const sponsor = sponsors.find((s) => s.id === r.sponsorId);
            return sponsor ? (
              <SponsorCard
                key={sponsor.id}
                sponsor={sponsor}
                explanation={r.explanation}
                rank={index + 1}
                onIntroduce={setSelected}
              />
            ) : null;
          })}
        </div>
      </section>
      {featured && featuredSponsor && (
        <FeaturedSponsor
          sponsor={featuredSponsor}
          explanation={featured.explanation}
          onIntroduce={setSelected}
        />
      )}
      <div className="privacy-strip">
        <ShieldCheck size={15} />
        <span>
          Your details stay yours. Contact information is only proposed for sharing with your
          explicit consent.
        </span>
      </div>
      <div className="flex items-center justify-center gap-1.5 mt-3 text-[10px] text-muted-foreground">
        <Sparkles size={11} />
        Hand-authored preview matches · Matching and introduction services not connected
      </div>
      <PageFooter />
      {selected && <IntroductionReview sponsor={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
