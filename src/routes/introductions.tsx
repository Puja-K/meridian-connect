import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
  Handshake,
  ArrowRight,
  ShieldCheck,
  LoaderCircle,
  CircleDot,
  RotateCcw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDemo } from "@/features/meridian/context";
import { sponsors } from "@/features/meridian/data";
import { SponsorMark } from "@/features/meridian/sponsor-card";
import { AttendeeProfile } from "@/features/meridian/attendee-profile";
import { PageFooter } from "@/features/meridian/shell";
import type { Introduction, UIState } from "@/features/meridian/types";
import { introductionStatus, isActiveIntroduction } from "@/features/meridian/types";
export const Route = createFileRoute("/introductions")({
  head: () => ({
    meta: [
      { title: "My introductions | Meridian Connect" },
      {
        name: "description",
        content:
          "Review synthetic introduction requests and sponsor-specific consent at Meridian Technology Summit.",
      },
      { property: "og:title", content: "My introductions | Meridian Connect" },
      {
        property: "og:description",
        content: "View introduction preview records, statuses, and consent controls.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Introductions,
});
function Introductions() {
  const { attendee, resetVersion } = useDemo();
  return <IntroductionHistory key={`${attendee.id}-${resetVersion}`} />;
}
function IntroductionHistory() {
  const { attendee, history } = useDemo();
  const active = history.filter(isActiveIntroduction).length;
  return (
    <>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">
            <Handshake size={14} />
            MY INTRODUCTIONS
          </div>
          <h1 className="page-title">Connections on your terms.</h1>
          <p className="page-subtitle">
            Review your requests and stay in control of sponsor-specific consent.
          </p>
        </div>
      </div>
      <AttendeeProfile />
      <div
        role="status"
        aria-atomic="true"
        className="mt-5 inline-flex max-w-full items-center gap-3 rounded-lg border border-border bg-card px-4 py-3"
      >
        <span className="font-display text-3xl font-semibold tabular-nums leading-none text-primary">
          {active}
        </span>
        <p className="text-sm font-semibold text-foreground">
          Active introduction {active === 1 ? "request" : "requests"}
        </p>
      </div>
      <div className="history-list">
        {history.map((i) => (
          <HistoryItem key={i.id} introduction={i} />
        ))}
      </div>
      {!history.length && (
        <div className="empty-state">
          <Handshake className="mx-auto text-primary mb-5" size={35} />
          <h2 className="section-title">No introduction requests yet</h2>
          <p className="section-note mb-6">There are no saved requests for {attendee.name}.</p>
          <Button asChild>
            <Link to="/">
              Discover sponsors
              <ArrowRight />
            </Link>
          </Button>
        </div>
      )}
      <div className="privacy-strip">
        <ShieldCheck size={15} />
        Consent belongs to you. Each authorization is specific to one sponsor.
      </div>
      <PageFooter />
    </>
  );
}
function HistoryItem({ introduction }: { introduction: Introduction }) {
  const { introductions } = useDemo();
  const [result, setResult] = useState<UIState<Introduction>>({ state: "idle" });
  const sponsor = sponsors.find((s) => s.id === introduction.sponsorId);
  if (!sponsor) return null;
  async function revoke() {
    setResult({ state: "loading" });
    try {
      setResult(
        await introductions.revokeSponsorConsent(introduction.attendeeId, introduction.sponsorId),
      );
    } catch {
      setResult({
        state: "error",
        code: "UNEXPECTED",
        message: "The consent service could not be reached. This record is unchanged.",
      });
    }
  }
  return (
    <article className="history-item">
      <div className="history-top">
        <SponsorMark sponsor={sponsor} />
        <div>
          <h2 className="section-title">{sponsor.name}</h2>
          <div className="section-note">
            Introduction request saved ·{" "}
            {new Date(introduction.requestedAt).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
              timeZone: "UTC",
            })}
          </div>
        </div>
        <span className={`tier status ${isActiveIntroduction(introduction) ? "Gold" : ""}`}>
          <CircleDot size={10} />
          {introductionStatus(introduction)}
        </span>
      </div>
      {introduction.disposition !== "submitted" && (
        <p className="section-note mt-3">
          {introduction.disposition === "accepted" ? "Accepted" : "Declined"} on{" "}
          {new Date(introduction.dispositionAt).toLocaleDateString("en-US", {
            dateStyle: "medium",
            timeZone: "UTC",
          })}
        </p>
      )}
      <div className="history-bottom">
        <div className="text-xs text-muted-foreground leading-relaxed">
          <span className="font-medium text-foreground">
            {introduction.consent === "revoked"
              ? "Previously authorized contact details"
              : "Authorized contact details"}
          </span>
          <div>Name · Email address · Role · Company</div>
        </div>
        {introduction.consent === "active" && (
          <Button
            variant="outline"
            size="sm"
            onClick={revoke}
            disabled={result.state === "loading"}
          >
            {result.state === "loading" ? <LoaderCircle className="animate-spin" /> : <RotateCcw />}
            Revoke consent
          </Button>
        )}
      </div>
      <details className="mt-4 text-xs text-muted-foreground">
        <summary className="cursor-pointer">View contact details</summary>
        <dl className="contact-fields mt-3">
          <dt>Full name</dt>
          <dd>{introduction.sharedFields.name}</dd>
          <dt>Email address</dt>
          <dd>{introduction.sharedFields.email}</dd>
          <dt>Role</dt>
          <dd>{introduction.sharedFields.role}</dd>
          <dt>Company</dt>
          <dd>{introduction.sharedFields.company}</dd>
        </dl>
      </details>
      {(result.state === "error" || result.state === "denied") && (
        <div className="notice error mt-4" role="alert">
          {result.message}
        </div>
      )}
    </article>
  );
}
