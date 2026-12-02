import { z } from "zod";
import { attendees, contactFields, sponsors } from "./data";
import { buildExplanationEvidence, fallbackOpportunity } from "./explanation-evidence";
import {
  sponsorRelevanceRatings,
  type Introduction,
  type ServiceResult,
  type SponsorServices,
  type SponsorInboxRequest,
  type SponsorRelevanceRating,
  type SponsorRelevanceFeedback,
} from "./types";

export const INTRODUCTION_STORAGE_KEY = "meridian-connect:introductions";
const requestSchema = z.object({
  id: z.string(),
  attendeeId: z.string(),
  sponsorId: z.string(),
  requestedAt: z.iso.datetime(),
});
const eventFields = ["name", "email", "role", "company"] as const;
const eventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("granted"),
    introductionId: z.string(),
    attendeeId: z.string(),
    sponsorId: z.string(),
    at: z.iso.datetime(),
    fields: z.tuple([
      z.literal("name"),
      z.literal("email"),
      z.literal("role"),
      z.literal("company"),
    ]),
  }),
  z.object({
    type: z.literal("revoked"),
    introductionId: z.string(),
    attendeeId: z.string(),
    sponsorId: z.string(),
    at: z.iso.datetime(),
  }),
]);
const legacySchema = z.object({
  version: z.literal(1),
  requests: z.array(requestSchema),
  consentEvents: z.array(eventSchema),
});
const dispositionSchema = z.discriminatedUnion("disposition", [
  z.object({ disposition: z.literal("submitted") }),
  z.object({ disposition: z.enum(["accepted", "declined"]), dispositionAt: z.iso.datetime() }),
]);
const versionTwoSchema = legacySchema.extend({
  version: z.literal(2),
  requests: z.array(z.intersection(requestSchema, dispositionSchema)),
});
const relevanceRatingSchema = z.enum(sponsorRelevanceRatings);
const storageSchema = versionTwoSchema.extend({
  version: z.literal(3),
  requests: z.array(
    z.intersection(
      requestSchema.extend({
        relevanceFeedback: z
          .object({
            rating: relevanceRatingSchema,
            ratedAt: z.iso.datetime(),
          })
          .optional(),
      }),
      dispositionSchema,
    ),
  ),
});
type StoredState = z.infer<typeof storageSchema>;
type IntroductionServices = Pick<
  SponsorServices,
  "requestIntroduction" | "revokeSponsorConsent" | "getIntroductionHistory"
>;

const emptyState: StoredState = { version: 3, requests: [], consentEvents: [] };
const initialSnapshot = {
  attendeeId: "a1",
  sponsorId: "",
  sponsorRevision: 0,
  enabled: true,
  resetVersion: 0,
  history: [] as Introduction[],
  inbox: [] as SponsorInboxRequest[],
};

function historyFor(state: StoredState, attendeeId: string): Introduction[] {
  const attendee = attendees.find(({ id }) => id === attendeeId);
  if (!attendee) return [];
  const grants = new Set(
    state.consentEvents
      .filter((event) => event.type === "granted" && event.attendeeId === attendeeId)
      .map(({ introductionId, sponsorId }) => JSON.stringify([introductionId, sponsorId])),
  );
  const revoked = new Set(
    state.consentEvents
      .filter((event) => event.type === "revoked" && event.attendeeId === attendeeId)
      .map(({ introductionId, sponsorId }) => JSON.stringify([introductionId, sponsorId])),
  );
  return state.requests
    .filter(
      (record) =>
        record.attendeeId === attendeeId && sponsors.some(({ id }) => id === record.sponsorId),
    )
    .flatMap(({ relevanceFeedback: _relevanceFeedback, ...record }) => {
      const key = JSON.stringify([record.id, record.sponsorId]);
      if (!grants.has(key)) return [];
      return [
        {
          ...record,
          consent: revoked.has(key) ? ("revoked" as const) : ("active" as const),
          sharedFields: contactFields(attendee),
          synthetic: true,
        },
      ];
    })
    .reverse();
}

function sponsorEvidence(attendeeId: string, sponsorId: string) {
  const attendee = attendees.find(({ id }) => id === attendeeId);
  const sponsor = sponsors.find(
    ({ id, approvalStatus }) => id === sponsorId && approvalStatus === "approved",
  );
  return attendee && sponsor ? buildExplanationEvidence(attendee, sponsor) : undefined;
}

function inboxFor(state: StoredState, sponsorId: string): SponsorInboxRequest[] {
  if (!sponsorId) return [];
  const ratings = new Map(
    state.requests
      .filter((record) => record.sponsorId === sponsorId)
      .map(({ id, relevanceFeedback }) => [id, relevanceFeedback]),
  );
  return attendees
    .flatMap(({ id }) =>
      historyFor(state, id).flatMap((record): SponsorInboxRequest[] => {
        if (record.sponsorId !== sponsorId) return [];
        const { id: requestId, requestedAt } = record;
        const disposition =
          record.disposition === "submitted"
            ? { disposition: record.disposition }
            : { disposition: record.disposition, dispositionAt: record.dispositionAt };
        const entry = { id: requestId, requestedAt, ...disposition };
        const evidence = sponsorEvidence(id, sponsorId);
        if (record.consent !== "active" || !evidence) return [{ ...entry, consent: "revoked" }];
        return [
          {
            ...entry,
            consent: "active",
            contact: record.sharedFields,
            opportunity: fallbackOpportunity(evidence),
            relevanceFeedback: ratings.get(requestId),
          },
        ];
      }),
    )
    .sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
}

function denied(code: string, message: string): ServiceResult<never> {
  return { state: "denied", code, message };
}
function storageError(): ServiceResult<never> {
  return {
    state: "error",
    code: "STORAGE_UNAVAILABLE",
    message: "Browser storage is unavailable. No change was saved.",
  };
}
function saved<T>(data: T): ServiceResult<T> {
  return { state: "success", mode: "synthetic-local", data };
}

export function createIntroductionStore() {
  let state = emptyState;
  let snapshot = initialSnapshot;
  const listeners = new Set<() => void>();
  let authorization:
    { token: symbol; attendeeId: string; sponsorId: string; revision: number } | undefined;

  function publish(changes: Partial<Omit<typeof initialSnapshot, "history" | "inbox">> = {}) {
    const next = { ...snapshot, ...changes };
    snapshot = {
      ...next,
      history: historyFor(state, next.attendeeId),
      inbox: inboxFor(state, next.sponsorId),
    };
    listeners.forEach((listener) => listener());
  }

  function load(): StoredState | null {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(INTRODUCTION_STORAGE_KEY);
      if (raw === null) return emptyState;
      const data: unknown = JSON.parse(raw);
      const parsed = storageSchema.safeParse(data);
      if (parsed.success) return parsed.data;
      const previous = versionTwoSchema.safeParse(data);
      if (previous.success) return { ...previous.data, version: 3 };
      const legacy = legacySchema.safeParse(data);
      return legacy.success
        ? {
            version: 3,
            requests: legacy.data.requests.map((request) => ({
              ...request,
              disposition: "submitted" as const,
            })),
            consentEvents: legacy.data.consentEvents,
          }
        : null;
    } catch {
      return null;
    }
  }

  function save(next: StoredState): boolean {
    if (typeof window === "undefined") return false;
    try {
      window.localStorage.setItem(INTRODUCTION_STORAGE_KEY, JSON.stringify(next));
    } catch {
      return false;
    }
    state = next;
    publish();
    return true;
  }

  function pairRevision(current: StoredState, attendeeId: string, sponsorId: string) {
    return current.consentEvents.filter(
      (event) => event.attendeeId === attendeeId && event.sponsorId === sponsorId,
    ).length;
  }

  function refresh(changes: Parameters<typeof publish>[0] = {}) {
    state = load() ?? emptyState;
    publish(changes);
  }

  const services: IntroductionServices = {
    async requestIntroduction(attendeeId, sponsorId, input) {
      if (!snapshot.enabled)
        return denied(
          "DISCOVERY_DISABLED",
          "Enable personalized discovery to request an introduction.",
        );
      if (
        attendeeId !== snapshot.attendeeId ||
        input?.authorized !== true ||
        input.sponsorId !== sponsorId ||
        !authorization ||
        input.authorization !== authorization.token ||
        authorization.attendeeId !== attendeeId ||
        authorization.sponsorId !== sponsorId
      )
        return denied(
          "CONSENT_REQUIRED",
          "Explicit consent from the selected attendee is required for this sponsor.",
        );
      const attendee = attendees.find(({ id }) => id === attendeeId);
      if (
        !attendee ||
        !sponsors.some(
          (sponsor) => sponsor.id === sponsorId && sponsor.approvalStatus === "approved",
        )
      ) {
        return denied("INELIGIBLE", "This sponsor is unavailable for introductions.");
      }
      const current = load();
      if (!current) return storageError();
      if (
        historyFor(current, attendeeId).some(
          (record) => record.sponsorId === sponsorId && record.consent === "active",
        )
      ) {
        return denied(
          "ALREADY_REQUESTED",
          "A request with consent for this sponsor is already in My introductions.",
        );
      }
      if (authorization.revision !== pairRevision(current, attendeeId, sponsorId)) {
        authorization = undefined;
        return denied(
          "CONSENT_REQUIRED",
          "Review the contact fields and authorize this sponsor again.",
        );
      }
      const requestedAt = new Date().toISOString();
      const record = {
        id: `request-${crypto.randomUUID()}`,
        attendeeId,
        sponsorId,
        requestedAt,
        disposition: "submitted" as const,
      };
      const next: StoredState = {
        ...current,
        requests: [...current.requests, record],
        consentEvents: [
          ...current.consentEvents,
          {
            type: "granted",
            introductionId: record.id,
            attendeeId,
            sponsorId,
            at: requestedAt,
            fields: [...eventFields],
          },
        ],
      };
      if (!save(next)) return storageError();
      authorization = undefined;
      return saved({
        ...record,
        consent: "active",
        sharedFields: contactFields(attendee),
        synthetic: true,
      });
    },
    async revokeSponsorConsent(attendeeId, sponsorId) {
      if (attendeeId !== snapshot.attendeeId)
        return denied("INELIGIBLE", "Select the attendee who granted this consent.");
      const current = load();
      if (!current) return storageError();
      const active = historyFor(current, attendeeId).find(
        (record) => record.sponsorId === sponsorId && record.consent === "active",
      );
      if (!active)
        return denied("NO_ACTIVE_CONSENT", "There is no active consent for this sponsor.");
      const next: StoredState = {
        ...current,
        consentEvents: [
          ...current.consentEvents,
          {
            type: "revoked",
            introductionId: active.id,
            attendeeId,
            sponsorId,
            at: new Date().toISOString(),
          },
        ],
      };
      if (!save(next)) return storageError();
      if (authorization?.sponsorId === sponsorId) authorization = undefined;
      return saved({ ...active, consent: "revoked" });
    },
    async getIntroductionHistory(attendeeId) {
      return saved(historyFor(state, attendeeId));
    },
  };

  function ownedRequest(current: StoredState, requestId: string) {
    if (!snapshot.sponsorId) return undefined;
    const request = current.requests.find(
      ({ id, sponsorId }) => id === requestId && sponsorId === snapshot.sponsorId,
    );
    if (!request) return undefined;
    const entry = historyFor(current, request.attendeeId).find(({ id }) => id === requestId);
    return entry && { ...request, consent: entry.consent };
  }

  const sponsorInbox = {
    async saveRelevanceFeedback(
      requestId: string,
      rating: SponsorRelevanceRating,
    ): Promise<ServiceResult<SponsorRelevanceFeedback>> {
      const parsed = relevanceRatingSchema.safeParse(rating);
      if (!parsed.success) return denied("INVALID_RATING", "Choose one of the available ratings.");

      const current = load();
      if (!current) return storageError();
      const request = ownedRequest(current, requestId);
      if (
        request?.consent !== "active" ||
        !sponsorEvidence(request.attendeeId, request.sponsorId)
      ) {
        return denied("FEEDBACK_UNAVAILABLE", "This request is no longer available for feedback.");
      }
      if (request.relevanceFeedback?.rating === parsed.data)
        return saved(request.relevanceFeedback);

      const relevanceFeedback = { rating: parsed.data, ratedAt: new Date().toISOString() };
      const next = {
        ...current,
        requests: current.requests.map((record) =>
          record.id === request.id && record.sponsorId === request.sponsorId
            ? { ...record, relevanceFeedback }
            : record,
        ),
      };
      if (!save(next)) return storageError();
      return saved(relevanceFeedback);
    },
    async respond(requestId: string, disposition: "accepted" | "declined") {
      const current = load();
      if (!current) return storageError();
      const request = ownedRequest(current, requestId);
      if (
        !request ||
        request.consent !== "active" ||
        request.disposition !== "submitted" ||
        !sponsorEvidence(request.attendeeId, request.sponsorId) ||
        (disposition !== "accepted" && disposition !== "declined")
      )
        return denied(
          "RESPONSE_UNAVAILABLE",
          "This request is no longer available for a response.",
        );

      const dispositionAt = new Date().toISOString();
      const next = {
        ...current,
        requests: current.requests.map((record) =>
          record.id === requestId ? { ...record, disposition, dispositionAt } : record,
        ),
      };
      if (!save(next)) return storageError();
      return saved(disposition);
    },
    async explain(requestId: string) {
      const revision = snapshot.sponsorRevision;
      const current = load();
      if (!current) return undefined;
      const request = ownedRequest(current, requestId);
      if (request?.consent !== "active") return undefined;
      const evidence = sponsorEvidence(request.attendeeId, request.sponsorId);
      if (!evidence) return undefined;
      try {
        const { explainMatchOnServer } = await import("./explanation.functions");
        function stillAuthorized() {
          const latest = load();
          const record = latest && ownedRequest(latest, requestId);
          return (
            revision === snapshot.sponsorRevision &&
            record?.consent === "active" &&
            record.requestedAt === request?.requestedAt &&
            record.attendeeId === request?.attendeeId
          );
        }
        if (!stillAuthorized()) return undefined;
        const result = await explainMatchOnServer({ data: { opportunity: evidence } });
        if (stillAuthorized() && result.state === "success") return result.data;
      } catch {
        // The inbox already displays the deterministic explanation while consent is active.
      }
      return undefined;
    },
  };

  return {
    services,
    sponsorInbox,
    getSnapshot: () => snapshot,
    getServerSnapshot: () => initialSnapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    connect() {
      if (typeof window === "undefined") return;
      function onStorage(event: StorageEvent) {
        if (event.key !== INTRODUCTION_STORAGE_KEY && event.key !== null) return;
        if (event.newValue === null) {
          authorization = undefined;
          refresh({
            resetVersion: snapshot.resetVersion + 1,
            sponsorRevision: snapshot.sponsorRevision + 1,
          });
          return;
        }
        refresh();
      }
      window.addEventListener("storage", onStorage);
      refresh();
      return () => window.removeEventListener("storage", onStorage);
    },
    setAttendeeId(attendeeId: string) {
      if (attendeeId === snapshot.attendeeId || !attendees.some(({ id }) => id === attendeeId))
        return;
      authorization = undefined;
      publish({ attendeeId });
    },
    setSponsorId(sponsorId: string) {
      if (
        sponsorId === snapshot.sponsorId ||
        (sponsorId && !sponsors.some(({ id }) => id === sponsorId))
      )
        return;
      refresh({ sponsorId, sponsorRevision: snapshot.sponsorRevision + 1 });
    },
    setEnabled(enabled: boolean) {
      if (enabled === snapshot.enabled) return;
      authorization = undefined;
      publish({ enabled });
    },
    authorize(sponsorId: string) {
      if (!snapshot.enabled) return undefined;
      const { attendeeId } = snapshot;
      authorization = {
        token: Symbol(),
        attendeeId,
        sponsorId,
        revision: pairRevision(state, attendeeId, sponsorId),
      };
      return authorization.token;
    },
    cancelAuthorization(token: symbol | undefined) {
      if (authorization?.token === token) authorization = undefined;
    },
    reset() {
      if (typeof window === "undefined") return false;
      try {
        window.localStorage.removeItem(INTRODUCTION_STORAGE_KEY);
      } catch {
        return false;
      }
      state = emptyState;
      authorization = undefined;
      publish({
        attendeeId: initialSnapshot.attendeeId,
        sponsorId: initialSnapshot.sponsorId,
        sponsorRevision: snapshot.sponsorRevision + 1,
        enabled: true,
        resetVersion: snapshot.resetVersion + 1,
      });
      return true;
    },
  };
}
