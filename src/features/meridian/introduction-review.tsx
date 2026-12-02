import { useEffect, useRef, useState } from "react";
import { ShieldCheck, ArrowRight, LoaderCircle } from "lucide-react";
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
      <DialogContent className="max-h-[90dvh] overflow-y-auto max-w-lg">
        <div className="page-eyebrow">
          <ShieldCheck size={14} />
          YOUR CONNECTION. YOUR CHOICE.
        </div>
        <DialogTitle className="text-2xl font-display">Review your introduction</DialogTitle>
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
            disabled={result.state === "loading" || result.state === "success"}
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
        <div className="notice">
          Confirmation saves a synthetic request in this browser. The sponsor receives no contact
          details or message.
        </div>
        {(result.state === "error" || result.state === "denied") && (
          <div className="notice error" role="alert">
            {result.message}
          </div>
        )}
        {result.state === "success" && (
          <div className="notice" role="status">
            Demo introduction request saved. You can review it in My introductions.
          </div>
        )}
        <div className="flex justify-end gap-3 pt-2">
          <Button variant="outline" onClick={onClose}>
            {result.state === "success" ? "Done" : "Cancel"}
          </Button>
          <Button
            disabled={!consent || result.state === "loading" || result.state === "success"}
            onClick={confirm}
          >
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
      </DialogContent>
    </Dialog>
  );
}
