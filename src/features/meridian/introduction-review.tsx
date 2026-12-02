import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ShieldCheck, ArrowRight, CircleCheck, LoaderCircle } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { contactFields } from "./data";
import { useDemo } from "./context";
import { SponsorMark } from "./sponsor-card";
import type { Sponsor, UIState, Introduction } from "./types";
type ReviewProps = { sponsor: Sponsor; onClose: () => void };

export function IntroductionReview(props: ReviewProps) {
  const { attendee, enabled, resetVersion } = useDemo();
  if (!enabled) return null;
  return <ConsentReview key={`${attendee.id}-${props.sponsor.id}-${resetVersion}`} {...props} />;
}

function ConsentReview({ sponsor, onClose }: ReviewProps) {
  const { attendee, introductions, authorize, cancelAuthorization } = useDemo();
  const [consent, setConsent] = useState(false);
  const authorization = useRef<symbol | undefined>(undefined);
  const submitting = useRef(false);
  useEffect(() => () => cancelAuthorization(authorization.current), [cancelAuthorization]);
  const [result, setResult] = useState<UIState<Introduction>>({ state: "idle" });
  const saved = result.state === "success";
  const opener = useRef<HTMLElement | null>(null);
  const confirmation = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (saved) confirmation.current?.focus();
  }, [saved]);
  const fields = contactFields(attendee);
  async function confirm() {
    const token = authorization.current;
    if (!consent || !token || submitting.current || result.state === "success") return;
    submitting.current = true;
    setResult({ state: "loading" });
    try {
      const response = await introductions.requestIntroduction(attendee.id, sponsor.id, {
        sponsorId: sponsor.id,
        authorized: consent,
        authorization: token,
        fields,
      });
      if (response.state === "denied" && response.code === "CONSENT_REQUIRED") {
        cancelAuthorization(token);
        authorization.current = undefined;
        setConsent(false);
      }
      setResult(response);
    } catch {
      setResult({
        state: "error",
        code: "UNEXPECTED",
        message: "The request could not be confirmed. Check My introductions before trying again.",
      });
    } finally {
      submitting.current = false;
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto max-w-lg"
        onOpenAutoFocus={() => {
          const active = document.activeElement;
          if (active instanceof HTMLElement) opener.current = active;
        }}
        onCloseAutoFocus={(event) => {
          const trigger = opener.current;
          if (!trigger?.isConnected) return;
          event.preventDefault();
          if (trigger instanceof HTMLButtonElement && trigger.disabled) {
            trigger.closest("article")?.querySelector("h3")?.focus();
          } else {
            trigger.focus();
          }
        }}
      >
        <div className="page-eyebrow">
          <ShieldCheck size={14} />
          YOUR CONNECTION. YOUR CHOICE.
        </div>
        <DialogTitle className="text-2xl font-display">Review your introduction</DialogTitle>
        {saved ? (
          <>
            <div
              ref={confirmation}
              tabIndex={-1}
              role="status"
              className="flex items-start gap-3 rounded-lg border border-emerald-700/30 bg-emerald-50 p-4 text-emerald-950 outline-offset-2 dark:border-emerald-400/40 dark:bg-emerald-950 dark:text-emerald-50"
            >
              <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">Introduction request submitted</p>
                <DialogDescription className="mt-1 text-sm text-current">
                  Your introduction request for {sponsor.name} has been saved. You can review it in
                  My Introductions.
                </DialogDescription>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button variant="outline" onClick={onClose}>
                Done
              </Button>
              <Button asChild>
                <Link to="/introductions" onClick={onClose}>
                  View My Introductions
                </Link>
              </Button>
            </div>
          </>
        ) : (
          <>
            {(result.state === "error" || result.state === "denied") && (
              <div className="notice error" role="alert">
                {result.message}
              </div>
            )}
            <DialogDescription>
              Review the contact details proposed for sharing with {sponsor.name}.
            </DialogDescription>
            <div className="flex items-center gap-3 py-2">
              <SponsorMark sponsor={sponsor} />
              <div>
                <h3 className="font-semibold">{sponsor.name}</h3>
                <p className="text-xs text-muted-foreground">{sponsor.tagline}</p>
              </div>
            </div>
            <dl className="contact-fields">
              <dt>Full name</dt>
              <dd>{fields.name}</dd>
              <dt>Email address</dt>
              <dd>{fields.email}</dd>
              <dt>Role</dt>
              <dd>{fields.role}</dd>
              <dt>Company</dt>
              <dd>{fields.company}</dd>
            </dl>
            <label className="consent-label">
              <input
                type="checkbox"
                checked={consent}
                disabled={result.state === "loading"}
                onChange={(e) => {
                  cancelAuthorization(authorization.current);
                  authorization.current = e.target.checked ? authorize(sponsor.id) : undefined;
                  setConsent(authorization.current !== undefined);
                  setResult({ state: "idle" });
                }}
              />
              <span>
                I authorize sharing <strong>only the four contact fields above</strong> with{" "}
                <strong>{sponsor.name}</strong> for this introduction.
              </span>
            </label>
            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button disabled={!consent || result.state === "loading"} onClick={confirm}>
                {result.state === "loading" ? (
                  <>
                    <LoaderCircle className="animate-spin" />
                    Confirming…
                  </>
                ) : (
                  <>
                    Confirm introduction
                    <ArrowRight />
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
