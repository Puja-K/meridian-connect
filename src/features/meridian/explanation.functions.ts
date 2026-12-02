import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { explainDisplayedMatch, explainSyntheticOpportunity } from "./explanation.server";

const evidenceItem = z.strictObject({
  evidenceId: z.string().max(40),
  text: z.string().max(500),
});
export const explainMatchOnServer = createServerFn({ method: "POST" })
  .validator(
    z.union([
      z.strictObject({ attendeeId: z.string().max(16), sponsorId: z.string().max(16) }),
      z.strictObject({
        opportunity: z.strictObject({
          attendeePriorities: z.array(evidenceItem).max(12),
          sponsorCapabilities: z.array(evidenceItem).max(12),
          sponsorDescription: z.string().max(1000),
        }),
      }),
    ]),
  )
  .handler(({ data }) =>
    "opportunity" in data
      ? explainSyntheticOpportunity(data.opportunity)
      : explainDisplayedMatch(data.attendeeId, data.sponsorId),
  );
