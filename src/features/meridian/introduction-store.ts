import { z } from "zod";
import { attendees, contactFields, sponsors } from "./data";
import type { Introduction, ServiceResult, SponsorServices } from "./types";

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
const storageSchema = z.object({
  version: z.literal(1),
  requests: z.array(requestSchema),
  consentEvents: z.array(eventSchema),
});
type StoredState = z.infer<typeof storageSchema>;
type IntroductionServices = Pick<
  SponsorServices,
  "requestIntroduction" | "revokeSponsorConsent" | "getIntroductionHistory"
>;

const emptyState: StoredState = { version: 1, requests: [], consentEvents: [] };
const initialSnapshot = {
  attendeeId: "a1",
  enabled: true,
  resetVersion: 0,
  history: [] as Introduction[],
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
    .flatMap((record) => {
      const key = JSON.stringify([record.id, record.sponsorId]);
      if (!grants.has(key)) return [];
      return [
        {
          ...record,
          status: revoked.has(key) ? ("revoked" as const) : ("requested" as const),
          sharedFields: contactFields(attendee),
          synthetic: true,
        },
      ];
    })
    .reverse();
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

  function publish(changes: Partial<Omit<typeof initialSnapshot, "history">> = {}) {
    const next = { ...snapshot, ...changes };
    snapshot = { ...next, history: historyFor(state, next.attendeeId) };
    listeners.forEach((listener) => listener());
  }

  function load() {
    if (typeof window === "undefined") return null;
    try {
      const raw = window.localStorage.getItem(INTRODUCTION_STORAGE_KEY);
      if (raw === null) return emptyState;
      const parsed = storageSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : emptyState;
    } catch (error) {
      return error instanceof SyntaxError ? emptyState : null;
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

  function refresh() {
    const loaded = load();
    if (loaded) {
      state = loaded;
      publish();
    }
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
          (record) => record.sponsorId === sponsorId && record.status === "requested",
        )
      ) {
        return denied(
          "ALREADY_REQUESTED",
          "An active request for this sponsor is already in My introductions.",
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
        id: `request-${current.requests.length + 1}`,
        attendeeId,
        sponsorId,
        requestedAt,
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
        status: "requested",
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
        (record) => record.sponsorId === sponsorId && record.status === "requested",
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
      return saved({ ...active, status: "revoked" });
    },
    async getIntroductionHistory(attendeeId) {
      return saved(historyFor(state, attendeeId));
    },
  };

  return {
    services,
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
        if (event.newValue === null) authorization = undefined;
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
        enabled: true,
        resetVersion: snapshot.resetVersion + 1,
      });
      return true;
    },
  };
}
