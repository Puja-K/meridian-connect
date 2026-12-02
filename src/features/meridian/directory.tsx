import { useState } from "react";
import { Grid2X2, Search, ShieldCheck } from "lucide-react";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { sponsors } from "./data";
import { useDemo } from "./context";
import { AttendeeProfile } from "./attendee-profile";
import { SponsorCard } from "./sponsor-card";
import { IntroductionReview } from "./introduction-review";
import { PageFooter } from "./shell";
import type { Sponsor } from "./types";
export function DirectoryView() {
  const { attendee, enabled, resetVersion } = useDemo();
  return <DirectoryContent key={`${attendee.id}-${enabled}-${resetVersion}`} />;
}
function DirectoryContent() {
  const { enabled } = useDemo();
  const [search, setSearch] = useState("");
  const [tier, setTier] = useState("all");
  const [selected, setSelected] = useState<Sponsor | null>(null);
  const filtered = [...sponsors]
    .sort((a, b) => a.name.localeCompare(b.name))
    .filter(
      (s) =>
        (tier === "all" || s.tier === tier) &&
        [s.name, s.description, ...s.capabilities, ...s.industries, ...s.targetRoles]
          .join(" ")
          .toLowerCase()
          .includes(search.toLowerCase()),
    );
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <Grid2X2 size={14} />
            SPONSOR DIRECTORY
          </div>
          <h1 className="page-title">Explore the possibilities.</h1>
          <p className="page-subtitle">
            All six technology sponsors. No personalization, just potential.
          </p>
        </div>
      </div>
      <AttendeeProfile />
      {!enabled && (
        <p className="notice mb-6">Enable personalized discovery to request introductions.</p>
      )}
      <div className="directory-tools">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 text-muted-foreground" size={16} />
          <Input
            className="pl-10 h-10 bg-card"
            aria-label="Search sponsors"
            placeholder="Search sponsors, capabilities, or industries…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="w-full sm:w-44">
          <Select value={tier} onValueChange={setTier}>
            <SelectTrigger className="h-10 bg-card" aria-label="Filter sponsorship tier">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All sponsor tiers</SelectItem>
              <SelectItem value="Platinum">Platinum</SelectItem>
              <SelectItem value="Gold">Gold</SelectItem>
              <SelectItem value="Silver">Silver</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="section-note mb-4" role="status">
        {filtered.length} sponsors · Alphabetical order · Synthetic demonstration data
      </div>
      <div className="sponsor-grid">
        {filtered.map((s) => (
          <SponsorCard
            key={s.id}
            sponsor={s}
            onIntroduce={setSelected}
            introductionsEnabled={enabled}
          />
        ))}
      </div>
      {!filtered.length && (
        <div className="empty-state">
          <Search className="mx-auto text-muted-foreground mb-4" size={28} />
          <h2 className="section-title">No sponsors found</h2>
          <p className="section-note">Try another capability or sponsor tier.</p>
        </div>
      )}
      <div className="privacy-strip">
        <ShieldCheck size={15} />
        You decide which connections to pursue.
      </div>
      <PageFooter />
      {selected && <IntroductionReview sponsor={selected} onClose={() => setSelected(null)} />}
    </>
  );
}
