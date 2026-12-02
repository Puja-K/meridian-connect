import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { Compass, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { AttendeeProfile } from "@/features/meridian/attendee-profile";
import { useDemo } from "@/features/meridian/context";
import { sponsors } from "@/features/meridian/data";
import { sponsorServices } from "@/features/meridian/services";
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
          "Discover sponsors ranked by relevance to your attendee profile at Meridian Technology Summit.",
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
  if (!enabled)
    return (
      <>
        <div className="notice mb-6">
          Personalized discovery is off. Browse all sponsors in the non-personalized directory.
        </div>
        <DirectoryView />
      </>
    );
  return <Discovery key={`${attendee.id}-${resetVersion}`} />;
}
function Discovery() {
  const { attendee } = useDemo();
  const [selected, setSelected] = useState<Sponsor | null>(null);
  const { data, isPending, isError } = useQuery({
    queryKey: ["sponsor-placements", attendee.id],
    queryFn: () =>
      Promise.all([
        sponsorServices.getSponsorRecommendations(attendee.id),
        sponsorServices.getFeaturedPlatinumSponsor(attendee.id),
      ]),
    staleTime: Infinity,
  });
  const [organicResult, featuredResult] = data ?? [];
  const organic = organicResult?.state === "success" ? organicResult.data : [];
  const featured = featuredResult?.state === "success" ? featuredResult.data : null;
  const featuredSponsor = sponsors.find((s) => s.id === featured?.sponsorId);
  const placementError = [organicResult, featuredResult].find(
    (result) => result !== undefined && result.state !== "success",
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
      {isPending && (
        <p role="status" className="notice">
          Finding sponsor recommendations…
        </p>
      )}
      {(isError || placementError) && (
        <div role="alert" className="notice">
          {placementError?.message ?? "Personalized recommendations are unavailable."}{" "}
          <Link to="/directory" className="underline">
            Open the sponsor directory
          </Link>
        </div>
      )}
      {organicResult?.state === "success" && (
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
                Ranked by similarity to your interests and business needs.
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
      )}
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
      <PageFooter />
      {selected && <IntroductionReview sponsor={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
