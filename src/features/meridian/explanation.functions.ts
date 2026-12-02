import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { explainDisplayedMatch } from "./explanation.server";

export const explainMatchOnServer = createServerFn({ method: "POST" })
  .validator(z.strictObject({ attendeeId: z.string().max(16), sponsorId: z.string().max(16) }))
  .handler(({ data }) => explainDisplayedMatch(data.attendeeId, data.sponsorId));
