import { useState } from "react";
import { ShieldCheck, ArrowRight, LoaderCircle } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { contactFields } from "./data";
import { useDemo } from "./context";
import { sponsorServices } from "./services";
import { SponsorMark } from "./sponsor-card";
import type { Sponsor, UIState, Introduction } from "./types";
export function IntroductionReview({
  sponsor,
  onClose,
}: {
  sponsor: Sponsor;
  onClose: () => void;
}) {
  const { attendee } = useDemo();
  const [consent, setConsent] = useState(false);
  const [result, setResult] = useState<UIState<Introduction>>({ state: "idle" });
  const fields = contactFields(attendee);
  async function confirm() {
    setResult({ state: "loading" });
    try {
      setResult(
        await sponsorServices.requestIntroduction(attendee.id, sponsor.id, {
          sponsorId: sponsor.id,
          authorized: consent,
          fields,
        }),
      );
    } catch {
      setResult({
        state: "error",
        code: "UNEXPECTED",
        message: "The service could not be reached. No sharing is confirmed.",
      });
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
            onChange={(e) => {
              setConsent(e.target.checked);
              setResult({ state: "idle" });
            }}
          />
          <span>
            I authorize sharing <strong>only the four contact fields above</strong> with{" "}
            <strong>{sponsor.name}</strong> for this introduction.
          </span>
        </label>
        <div className="notice">
          Synthetic preview only. The introduction service is not connected; confirmation will not
          save a request or share contact details.
        </div>
        {(result.state === "error" || result.state === "denied") && (
          <div className="notice error" role="alert">
            {result.message}
          </div>
        )}
        {result.state === "success" && (
          <div className="notice" role="status">
            {result.mode === "synthetic-preview"
              ? "Synthetic response only — no real introduction was saved."
              : "Introduction requested."}
          </div>
        )}
        <div className="flex justify-end gap-3 pt-2">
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
      </DialogContent>
    </Dialog>
  );
}
