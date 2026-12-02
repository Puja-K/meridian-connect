import {
  Layers,
  Network,
  ShieldCheck,
  Database,
  Workflow,
  Cloud,
  ArrowRight,
  BadgeCheck,
  Sparkles,
  Award,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Sponsor } from "./types";
const marks = {
  layers: Layers,
  network: Network,
  shield: ShieldCheck,
  database: Database,
  workflow: Workflow,
  cloud: Cloud,
};
export function SponsorMark({ sponsor }: { sponsor: Sponsor }) {
  const Icon = marks[sponsor.mark];
  return (
    <span className={`sponsor-mark ${sponsor.mark}`}>
      <Icon size={25} strokeWidth={1.8} />
    </span>
  );
}
export function TierBadge({ sponsor }: { sponsor: Sponsor }) {
  return (
    <span className={`tier ${sponsor.tier}`}>
      <Award size={11} />
      {sponsor.tier}
    </span>
  );
}
export function SponsorCard({
  sponsor,
  explanation,
  onIntroduce,
  rank,
  introductionsEnabled = true,
}: {
  sponsor: Sponsor;
  explanation?: string;
  onIntroduce: (sponsor: Sponsor) => void;
  rank?: number;
  introductionsEnabled?: boolean;
}) {
  return (
    <article className="sponsor-card">
      <div className="card-top">
        <SponsorMark sponsor={sponsor} />
        <TierBadge sponsor={sponsor} />
      </div>
      <h3 className="sponsor-name">{sponsor.name}</h3>
      <p className="sponsor-description">{sponsor.description}</p>
      <div className="capabilities">
        <div className="approved-label">
          <BadgeCheck size={12} />
          {sponsor.approvalStatus === "approved"
            ? "Approved capabilities"
            : "Capabilities awaiting approval"}
        </div>
        <div className="chips">
          {sponsor.capabilities.map((c) => (
            <span className="chip" key={c}>
              {c}
            </span>
          ))}
        </div>
      </div>
      {explanation ? (
        <div className="match-explanation">
          <div className="match-label">
            <Sparkles size={13} />
            Why this connection · Preview explanation
          </div>
          <p className="match-text">{explanation}</p>
        </div>
      ) : (
        <div className="match-explanation">
          <div className="approved-label">Industry fit</div>
          <p className="match-text">{sponsor.industries.join(" · ")}</p>
          <div className="approved-label mt-3">Target roles</div>
          <p className="match-text">{sponsor.targetRoles.join(" · ")}</p>
        </div>
      )}
      <Button
        variant="outline"
        className="w-full justify-between text-primary"
        onClick={() => onIntroduce(sponsor)}
        disabled={!introductionsEnabled || sponsor.approvalStatus !== "approved"}
      >
        Request introduction
        <ArrowRight />
      </Button>
      {rank && (
        <div className="rank mt-3 justify-center">
          <TrendingUp size={11} />
          Organic recommendation #{rank}
        </div>
      )}
    </article>
  );
}
export function FeaturedSponsor({
  sponsor,
  explanation,
  onIntroduce,
}: {
  sponsor: Sponsor;
  explanation: string;
  onIntroduce: (sponsor: Sponsor) => void;
}) {
  return (
    <article className="featured-panel">
      <div className="featured-label">
        <Sparkles size={13} />
        FEATURED PLATINUM SPONSOR <span className="sponsored-tag">Sponsored</span>
      </div>
      <div className="featured-body">
        <SponsorMark sponsor={sponsor} />
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="sponsor-name">{sponsor.name}</h3>
            <TierBadge sponsor={sponsor} />
          </div>
          <p className="featured-copy">Preview explanation · {explanation}</p>
          <div className="approved-label">
            <BadgeCheck size={12} />
            Approved capabilities
          </div>
          <div className="chips">
            {sponsor.capabilities.map((c) => (
              <span key={c} className="chip interest-chip">
                {c}
              </span>
            ))}
          </div>
        </div>
        <div className="featured-action">
          <Button onClick={() => onIntroduce(sponsor)} className="justify-between">
            Request introduction
            <ArrowRight />
          </Button>
          <span>Separate from your organic matches</span>
        </div>
      </div>
    </article>
  );
}
