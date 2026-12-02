import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Check, CircleDot, Inbox, ShieldCheck, Sparkles } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useDemo } from "@/features/meridian/context";
import { sponsors } from "@/features/meridian/data";
import { OPPORTUNITY_REVISION } from "@/features/meridian/explanation-evidence";
import { PageFooter } from "@/features/meridian/shell";
import {
  introductionStatus,
  sponsorRelevanceRatings,
  type SponsorInboxRequest,
  type SponsorRelevanceRating,
} from "@/features/meridian/types";

export const Route = createFileRoute("/sponsor-inbox")({
  head: () => ({
    meta: [
      { title: "Sponsor Inbox | Meridian Connect" },
      {
        name: "description",
        content: "Review synthetic, consented introduction requests and respond as a demo sponsor.",
      },
    ],
  }),
  component: SponsorInbox,
});

const formatDate = (date: string) =>
  new Date(date).toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });

function SponsorInbox() {
  const { sponsorId, setSponsorId, inbox, sponsorRevision } = useDemo();
  const metrics = [
    [
      "Awaiting response",
      inbox.filter((r) => r.consent === "active" && r.disposition === "submitted").length,
    ],
    ["Accepted introductions", inbox.filter((r) => r.disposition === "accepted").length],
    ["Declined introductions", inbox.filter((r) => r.disposition === "declined").length],
  ] as const;
  const ratings = inbox.flatMap((request) =>
    request.consent === "active" && request.relevanceFeedback
      ? [request.relevanceFeedback.rating]
      : [],
  );
  const highlyRelevant = ratings.filter((rating) => rating === "high").length;

  return (
    <>
      <div className="page-heading">
        <div>
          <h1 className="page-title">Sponsor Inbox</h1>
          <p className="page-subtitle">
            Review introduction requests from attendees interested in connecting with your
            organization.
          </p>
        </div>
      </div>
      <div className="history-item">
        <label htmlFor="demo-sponsor" className="block text-sm font-semibold">
          Demo sponsor
        </label>
        <select
          id="demo-sponsor"
          value={sponsorId}
          onChange={(event) => setSponsorId(event.target.value)}
          className="mt-2 w-full max-w-xs rounded-md border border-border bg-background px-3 py-2 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
        >
          <option value="">Select a sponsor</option>
          {sponsors.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
        <p className="section-note mt-3">
          Switch sponsor personas to explore this single-browser demo. Responses stay in this
          browser.
        </p>
      </div>
      {sponsorId && (
        <dl
          className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
          aria-label="Introduction summary"
        >
          {metrics.map(([label, count]) => (
            <div
              key={label}
              className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3"
            >
              <dt className="text-sm font-semibold">{label}</dt>
              <dd className="ml-auto font-display text-2xl font-semibold tabular-nums text-primary">
                {count}
              </dd>
            </div>
          ))}
          <div className="rounded-lg border border-border bg-card px-4 py-3">
            <dt className="text-sm font-semibold">Highly relevant matches</dt>
            <dd className="mt-1">
              {ratings.length ? (
                <>
                  <p className="font-display font-semibold tabular-nums text-primary">
                    {highlyRelevant} of {ratings.length} rated{" "}
                    {ratings.length === 1 ? "introduction" : "introductions"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Rated highly relevant by this sponsor.
                  </p>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">No feedback yet.</p>
              )}
            </dd>
          </div>
        </dl>
      )}
      {inbox.length > 0 ? (
        <div className="history-list">
          {inbox.map((request) => (
            <RequestCard key={`${sponsorRevision}:${request.id}`} request={request} />
          ))}
        </div>
      ) : (
        <div className="empty-state mt-6">
          <Inbox className="mx-auto mb-5 text-primary" size={35} aria-hidden="true" />
          <h2 className="section-title">
            {sponsorId ? "No introduction requests yet." : "Select a sponsor to view their inbox."}
          </h2>
        </div>
      )}
      <div className="privacy-strip">
        <ShieldCheck size={15} aria-hidden="true" />
        Contact details are visible only while the attendee’s consent for this sponsor is active.
      </div>
      <PageFooter />
    </>
  );
}

function RequestCard({ request }: { request: SponsorInboxRequest }) {
  const { sponsorInbox } = useDemo();
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>();
  const [saving, setSaving] = useState(false);
  async function respond(disposition: "accepted" | "declined") {
    setSaving(true);
    const result = await sponsorInbox.respond(request.id, disposition);
    setFeedback(
      result.state === "success"
        ? {
            error: false,
            text: disposition === "accepted" ? "Introduction accepted." : "Introduction declined.",
          }
        : { error: true, text: result.message },
    );
    setSaving(false);
  }
  return (
    <article className="history-item">
      {feedback && request.consent === "active" && (
        <p
          className={`notice mb-4 ${feedback.error ? "error" : ""}`}
          role={feedback.error ? "alert" : "status"}
        >
          {feedback.text}
        </p>
      )}
      <div className="flex flex-wrap items-start gap-3">
        <div>
          <h2 className="section-title">
            {request.consent === "active" ? request.contact.name : "Introduction request"}
          </h2>
          {request.consent === "active" && (
            <p className="section-note">
              {request.contact.role} · {request.contact.company}
            </p>
          )}
          <p className="section-note">
            Submitted <time dateTime={request.requestedAt}>{formatDate(request.requestedAt)}</time>
          </p>
        </div>
        <span
          className={`tier status sm:ml-auto ${request.consent === "active" && request.disposition === "submitted" ? "Gold" : ""}`}
        >
          <CircleDot size={10} aria-hidden="true" />
          {introductionStatus(request)}
        </span>
      </div>
      {request.disposition !== "submitted" && (
        <p className="section-note mt-2">
          {request.disposition === "accepted" ? "Accepted" : "Declined"} on{" "}
          <time dateTime={request.dispositionAt}>{formatDate(request.dispositionAt)}</time>
        </p>
      )}
      {request.consent === "active" && (
        <>
          <Opportunity request={request} />
          <div className="mt-4 text-sm">
            <span className="font-semibold">Authorized email</span>
            <p className="break-all text-muted-foreground">{request.contact.email}</p>
          </div>
          {request.disposition === "submitted" && (
            <div className="mt-5 flex flex-wrap gap-2">
              <Button disabled={saving} onClick={() => void respond("accepted")}>
                <Check />
                Accept introduction
              </Button>
              <Button disabled={saving} variant="outline" onClick={() => void respond("declined")}>
                Decline
              </Button>
            </div>
          )}
          <RelevanceFeedback request={request} />
        </>
      )}
    </article>
  );
}

const ratingLabels: Record<SponsorRelevanceRating, string> = {
  high: "Highly relevant",
  somewhat: "Somewhat relevant",
  low: "Not relevant",
};

function RelevanceFeedback({
  request,
}: {
  request: Extract<SponsorInboxRequest, { consent: "active" }>;
}) {
  const { sponsorInbox } = useDemo();
  const [result, setResult] = useState<{ saved: boolean; message: string }>();
  const questionId = `${request.id}-relevance`;

  async function saveRating(rating: SponsorRelevanceRating) {
    const result = await sponsorInbox.saveRelevanceFeedback(request.id, rating);
    setResult(
      result.state === "success"
        ? { saved: true, message: "Feedback saved." }
        : { saved: false, message: result.message },
    );
  }

  return (
    <div className="mt-5 border-t border-border pt-4">
      <h3 id={questionId} className="text-sm font-semibold">
        How relevant is this introduction to your business?
      </h3>
      <RadioGroup
        aria-labelledby={questionId}
        value={request.relevanceFeedback?.rating ?? ""}
        onValueChange={(value: SponsorRelevanceRating) => void saveRating(value)}
        className="mt-2 flex flex-wrap"
      >
        {sponsorRelevanceRatings.map((rating) => {
          const id = `${questionId}-${rating}`;
          const selected = request.relevanceFeedback?.rating === rating;
          return (
            <label
              key={rating}
              htmlFor={id}
              className={`flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm ${selected ? "border-primary bg-accent" : "border-border"}`}
            >
              <RadioGroupItem id={id} value={rating} />
              {ratingLabels[rating]}
            </label>
          );
        })}
      </RadioGroup>
      <p role="status" className="text-xs text-muted-foreground">
        {result?.saved && <span className="mt-2 block">{result.message}</span>}
      </p>
      {result && !result.saved && (
        <p role="alert" className="notice error mt-2">
          {result.message}
        </p>
      )}
    </div>
  );
}

function Opportunity({
  request,
}: {
  request: Extract<SponsorInboxRequest, { consent: "active" }>;
}) {
  const { sponsorInbox, sponsorRevision } = useDemo();
  const query = useQuery({
    queryKey: [
      "sponsor-opportunity",
      OPPORTUNITY_REVISION,
      sponsorRevision,
      request.id,
      request.requestedAt,
      request.opportunity.evidenceIds,
    ],
    queryFn: async () => (await sponsorInbox.explain(request.id)) ?? null,
    retry: false,
    staleTime: 60_000,
    gcTime: 0,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const explanation = query.data ?? request.opportunity;
  const priority = explanation.matchedNeeds[0];
  return (
    <>
      {priority && (
        <p className="mt-4 text-sm">
          <span className="font-semibold">
            {priority.evidenceId.startsWith("attendee-need-")
              ? "Stated business need"
              : "Declared interest"}
          </span>
          <span className="block text-muted-foreground">{priority.text}</span>
        </p>
      )}
      <div className="match-explanation mt-4">
        <h3 className="match-label">
          <Sparkles size={13} aria-hidden="true" />
          Why this opportunity?
        </h3>
        <p className="match-text" aria-live="polite">
          {explanation.summary}
        </p>
      </div>
    </>
  );
}
