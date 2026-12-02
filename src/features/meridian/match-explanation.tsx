import { useQuery } from "@tanstack/react-query";
import { Sparkles } from "lucide-react";
import { EXPLANATION_REVISION } from "./explanation-evidence";
import { getExplanationEvidenceVersion, sponsorServices } from "./services";
import type { MatchExplanation } from "./types";

export function MatchExplanationPanel({ fallback }: { fallback: MatchExplanation }) {
  const { attendeeId, sponsorId } = fallback;
  const evidenceVersion = getExplanationEvidenceVersion(attendeeId, sponsorId);
  const { data } = useQuery({
    queryKey: ["match-explanation", attendeeId, sponsorId, evidenceVersion, EXPLANATION_REVISION],
    queryFn: () => sponsorServices.generateMatchExplanation(attendeeId, sponsorId),
    enabled: typeof window !== "undefined" && evidenceVersion !== undefined,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    staleTime: (query) => {
      const result = query.state.data;
      return result?.state === "success" && result.data.source === "llm" ? Infinity : 60_000;
    },
    // This synthetic demo has a fixed set of displayed pairs. Keep their results across routes.
    gcTime: Infinity,
  });
  const explanation =
    data?.state === "success" &&
    data.data.attendeeId === attendeeId &&
    data.data.sponsorId === sponsorId
      ? data.data
      : fallback;
  return (
    <div className="match-explanation">
      <div aria-live="polite">
        <div className="match-label">
          <Sparkles size={13} />
          {explanation.source === "llm" ? "AI explanation" : "Evidence preview"}
        </div>
        <p className="match-text">{explanation.summary}</p>
      </div>
    </div>
  );
}
