import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attendees, contactFields, sponsors } from "@/features/meridian/data";
import {
  createIntroductionStore,
  INTRODUCTION_STORAGE_KEY,
} from "@/features/meridian/introduction-store";

type Store = ReturnType<typeof createIntroductionStore>;
const cleanup: (() => void)[] = [];
const canonicalFields = contactFields(attendees[0]!);
const consent = (store: Store, sponsorId: string) => ({
  sponsorId,
  authorization: store.authorize(sponsorId),
  authorized: true,
  fields: canonicalFields,
});
const history = async (store: Store, attendeeId = "a1") => {
  const result = await store.services.getIntroductionHistory(attendeeId);
  if (result.state !== "success") throw new Error(result.message);
  return result.data;
};
const connect = (store: Store) => {
  const disconnect = store.connect();
  if (disconnect) cleanup.push(disconnect);
};
function stored() {
  return JSON.parse(localStorage.getItem(INTRODUCTION_STORAGE_KEY) ?? "null");
}

beforeEach(() => localStorage.removeItem(INTRODUCTION_STORAGE_KEY));
afterEach(() => {
  for (const disconnect of cleanup.splice(0)) disconnect();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("Browser-local introduction service", () => {
  it("rejects asserted consent without a current grant token", async () => {
    const store = createIntroductionStore();
    expect(
      await store.services.requestIntroduction("a1", "s1", {
        sponsorId: "s1",
        authorized: true,
        fields: canonicalFields,
      }),
    ).toMatchObject({ state: "denied", code: "CONSENT_REQUIRED" });
    expect(stored()).toBeNull();
  });

  it("rejects a token copied to a different sponsor even when the input ID is changed", async () => {
    const store = createIntroductionStore();
    const authorization = consent(store, "s1");
    expect(
      await store.services.requestIntroduction("a1", "s2", { ...authorization, sponsorId: "s2" }),
    ).toMatchObject({ state: "denied", code: "CONSENT_REQUIRED" });
    expect(stored()).toBeNull();
  });

  it("rejects a token both before and after switching attendees", async () => {
    const store = createIntroductionStore();
    const authorization = consent(store, "s1");
    expect(await store.services.requestIntroduction("a2", "s1", authorization)).toMatchObject({
      state: "denied",
      code: "CONSENT_REQUIRED",
    });
    store.setAttendeeId("a2");
    expect(await store.services.requestIntroduction("a2", "s1", authorization)).toMatchObject({
      state: "denied",
      code: "CONSENT_REQUIRED",
    });
    store.setAttendeeId("a1");
    expect(await store.services.requestIntroduction("a1", "s1", authorization)).toMatchObject({
      state: "denied",
      code: "CONSENT_REQUIRED",
    });
    expect(stored()).toBeNull();
  });

  it("denies an unapproved sponsor with otherwise valid consent", async () => {
    const store = createIntroductionStore();
    const sponsor = sponsors[0]!;
    const original = sponsor.approvalStatus;
    try {
      const authorization = consent(store, sponsor.id);
      sponsor.approvalStatus = "pending";
      expect(
        await store.services.requestIntroduction("a1", sponsor.id, authorization),
      ).toMatchObject({
        state: "denied",
        code: "INELIGIBLE",
      });
      expect(stored()).toBeNull();
    } finally {
      sponsor.approvalStatus = original;
    }
  });

  it("records a timestamped grant atomically and derives contact fields from the fixture", async () => {
    const store = createIntroductionStore();
    const result = await store.services.requestIntroduction("a1", "s1", {
      ...consent(store, "s1"),
      fields: { ...canonicalFields, email: "tampered@example.invalid" },
    });
    expect(result).toMatchObject({
      state: "success",
      mode: "synthetic-local",
      data: { sharedFields: canonicalFields },
    });
    if (result.state !== "success") throw new Error(result.message);
    expect(stored()).toEqual({
      version: 3,
      requests: [
        {
          id: result.data.id,
          attendeeId: "a1",
          sponsorId: "s1",
          requestedAt: result.data.requestedAt,
          disposition: "submitted",
        },
      ],
      consentEvents: [
        {
          introductionId: result.data.id,
          attendeeId: "a1",
          sponsorId: "s1",
          type: "granted",
          at: result.data.requestedAt,
          fields: ["name", "email", "role", "company"],
        },
      ],
    });
    expect(localStorage.getItem(INTRODUCTION_STORAGE_KEY)).not.toContain(canonicalFields.email);
  });

  it("revokes only the selected sponsor and requires fresh consent to request again", async () => {
    const store = createIntroductionStore();
    const firstGrant = consent(store, "s1");
    await store.services.requestIntroduction("a1", "s1", firstGrant);
    await store.services.requestIntroduction("a1", "s2", consent(store, "s2"));
    const unusedGrant = consent(store, "s1");
    expect(await store.services.revokeSponsorConsent("a1", "s1")).toMatchObject({
      state: "success",
      data: { sponsorId: "s1", consent: "revoked" },
    });
    expect(stored().consentEvents[2]).toMatchObject({
      type: "revoked",
      sponsorId: "s1",
      at: expect.any(String),
    });
    for (const grant of [firstGrant, unusedGrant]) {
      expect(await store.services.requestIntroduction("a1", "s1", grant)).toMatchObject({
        state: "denied",
        code: "CONSENT_REQUIRED",
      });
    }
    expect(
      await store.services.requestIntroduction("a1", "s1", consent(store, "s1")),
    ).toMatchObject({
      state: "success",
    });
    expect((await history(store)).map(({ sponsorId, consent }) => [sponsorId, consent])).toEqual([
      ["s1", "active"],
      ["s2", "active"],
      ["s1", "revoked"],
    ]);
  });

  it("denies revocation for a different selected attendee", async () => {
    const store = createIntroductionStore();
    await store.services.requestIntroduction("a1", "s1", consent(store, "s1"));
    store.setAttendeeId("a2");
    expect(await store.services.revokeSponsorConsent("a1", "s1")).toMatchObject({
      state: "denied",
      code: "INELIGIBLE",
    });
    expect(await history(store)).toMatchObject([{ consent: "active", disposition: "submitted" }]);
  });

  it("reads persisted, isolated histories after a simulated reload", async () => {
    const store = createIntroductionStore();
    await store.services.requestIntroduction("a1", "s1", consent(store, "s1"));
    store.setAttendeeId("a2");
    await store.services.requestIntroduction("a2", "s1", consent(store, "s1"));
    await store.services.revokeSponsorConsent("a2", "s1");
    const reloaded = createIntroductionStore();
    expect(reloaded.getServerSnapshot().history).toEqual([]);
    connect(reloaded);
    expect(reloaded.getSnapshot().history).toMatchObject([
      { attendeeId: "a1", consent: "active", disposition: "submitted" },
    ]);
    reloaded.setAttendeeId("a2");
    expect(reloaded.getSnapshot().history).toEqual(await history(reloaded, "a2"));
    expect(reloaded.getSnapshot().history).toMatchObject([
      { attendeeId: "a2", consent: "revoked" },
    ]);
  });

  it("blocks duplicate active requests from repeated submits or separate grants", async () => {
    const store = createIntroductionStore();
    const grant = consent(store, "s1");
    const results = await Promise.all([
      store.services.requestIntroduction("a1", "s1", grant),
      store.services.requestIntroduction("a1", "s1", grant),
    ]);
    expect(results.map(({ state }) => state)).toEqual(["success", "denied"]);
    expect(
      await store.services.requestIntroduction("a1", "s1", consent(store, "s1")),
    ).toMatchObject({
      state: "denied",
      code: "ALREADY_REQUESTED",
    });
    expect(stored().requests).toHaveLength(1);
    expect(stored().consentEvents).toHaveLength(1);
  });

  it("blocks creation while disabled and discards consent from before the toggle", async () => {
    const store = createIntroductionStore();
    const grant = consent(store, "s1");
    store.setEnabled(false);
    expect(await store.services.requestIntroduction("a1", "s1", grant)).toMatchObject({
      state: "denied",
      code: "DISCOVERY_DISABLED",
    });
    store.setEnabled(true);
    expect(await store.services.requestIntroduction("a1", "s1", grant)).toMatchObject({
      state: "denied",
      code: "CONSENT_REQUIRED",
    });
    expect(stored()).toBeNull();
  });

  it("resets persisted history and controls without clearing another app's storage", async () => {
    const store = createIntroductionStore();
    localStorage.setItem("other-app", "keep");
    store.setAttendeeId("a2");
    await store.services.requestIntroduction("a2", "s1", consent(store, "s1"));
    store.setEnabled(false);
    expect(store.reset()).toBe(true);
    expect(store.getSnapshot()).toMatchObject({
      attendeeId: "a1",
      enabled: true,
      history: [],
      resetVersion: 1,
    });
    expect(stored()).toBeNull();
    expect(localStorage.getItem("other-app")).toBe("keep");
    localStorage.removeItem("other-app");
  });

  it.each(["{", '{"version":4,"requests":[],"consentEvents":[]}'])(
    "loads malformed or unsupported history safely",
    async (raw) => {
      localStorage.setItem(INTRODUCTION_STORAGE_KEY, raw);
      const store = createIntroductionStore();
      connect(store);
      expect(await history(store)).toEqual([]);
      expect(
        await store.services.requestIntroduction("a1", "s1", consent(store, "s1")),
      ).toMatchObject({
        state: "error",
      });
      expect(localStorage.getItem(INTRODUCTION_STORAGE_KEY)).toBe(raw);
      expect(store.reset()).toBe(true);
    },
  );

  it("leaves history and authorization intact when writes fail", async () => {
    const store = createIntroductionStore();
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    const grant = consent(store, "s1");
    expect(await store.services.requestIntroduction("a1", "s1", grant)).toMatchObject({
      state: "error",
      code: "STORAGE_UNAVAILABLE",
    });
    expect(await history(store)).toEqual([]);
    setItem.mockRestore();
    await store.services.requestIntroduction("a1", "s1", grant);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("Blocked");
    });
    expect(await store.services.revokeSponsorConsent("a1", "s1")).toMatchObject({
      state: "error",
      code: "STORAGE_UNAVAILABLE",
    });
    expect(await history(store)).toMatchObject([{ consent: "active", disposition: "submitted" }]);
  });

  it("returns safe defaults when reads are blocked or window is absent", async () => {
    const getItem = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("Blocked");
    });
    const store = createIntroductionStore();
    connect(store);
    expect(await history(store)).toEqual([]);
    expect(
      await store.services.requestIntroduction("a1", "s1", consent(store, "s1")),
    ).toMatchObject({
      state: "error",
      code: "STORAGE_UNAVAILABLE",
    });
    getItem.mockClear();
    vi.stubGlobal("window", undefined);
    const serverStore = createIntroductionStore();
    expect(serverStore.connect()).toBeUndefined();
    expect(serverStore.getServerSnapshot().history).toEqual([]);
    expect(serverStore.reset()).toBe(false);
    expect(getItem).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("Sponsor inbox service", () => {
  async function submit(store: Store, sponsorId = "s1") {
    const result = await store.services.requestIntroduction(
      "a1",
      sponsorId,
      consent(store, sponsorId),
    );
    if (result.state !== "success") throw new Error(result.message);
    return result.data;
  }

  it("migrates version-one records without changing the request ID, date or consent history", async () => {
    const firstStore = createIntroductionStore();
    const active = await submit(firstStore, "s1");
    const revoked = await submit(firstStore, "s2");
    await firstStore.services.revokeSponsorConsent("a1", "s2");
    const current = stored();
    const legacy = {
      version: 1,
      requests: [active, revoked].map(({ id, attendeeId, sponsorId, requestedAt }) => ({
        id,
        attendeeId,
        sponsorId,
        requestedAt,
      })),
      consentEvents: current.consentEvents,
    };
    localStorage.setItem(INTRODUCTION_STORAGE_KEY, JSON.stringify(legacy));
    const store = createIntroductionStore();
    connect(store);
    expect(store.getSnapshot().history).toMatchObject([
      {
        id: revoked.id,
        requestedAt: revoked.requestedAt,
        disposition: "submitted",
        consent: "revoked",
      },
      {
        id: active.id,
        requestedAt: active.requestedAt,
        disposition: "submitted",
        consent: "active",
      },
    ]);
    expect(stored()).toEqual(legacy);
    store.setSponsorId("s1");
    expect(await store.sponsorInbox.respond(active.id, "accepted")).toMatchObject({
      state: "success",
    });
    expect(stored()).toMatchObject({ version: 3, consentEvents: legacy.consentEvents });
  });

  it("scopes requests and writes to the selected sponsor, persists dispositions and resets", async () => {
    const store = createIntroductionStore();
    expect(store.getSnapshot().inbox).toEqual([]);
    const first = await submit(store, "s1");
    const second = await submit(store, "s2");
    store.setAttendeeId("a2");
    store.setSponsorId("s1");
    expect(store.getSnapshot().inbox).toMatchObject([{ id: first.id, contact: canonicalFields }]);
    const before = stored();
    for (const id of [second.id, "missing"]) {
      expect(await store.sponsorInbox.respond(id, "accepted")).toMatchObject({ state: "denied" });
      expect(await store.sponsorInbox.explain(id)).toBeUndefined();
      expect(stored()).toEqual(before);
    }
    expect(await store.sponsorInbox.respond(first.id, "accepted")).toMatchObject({
      state: "success",
    });
    const accepted = stored();
    for (const disposition of ["accepted", "declined"] as const) {
      expect(await store.sponsorInbox.respond(first.id, disposition)).toMatchObject({
        state: "denied",
      });
      expect(stored()).toEqual(accepted);
    }
    store.setSponsorId("s2");
    expect(store.getSnapshot().inbox).toMatchObject([{ id: second.id, disposition: "submitted" }]);
    expect(await store.sponsorInbox.respond(second.id, "declined")).toMatchObject({
      state: "success",
    });
    const reloaded = createIntroductionStore();
    connect(reloaded);
    expect(reloaded.getSnapshot().history).toMatchObject([
      { id: second.id, disposition: "declined", dispositionAt: expect.any(String) },
      { id: first.id, disposition: "accepted", dispositionAt: expect.any(String) },
    ]);
    reloaded.setSponsorId("s2");
    expect(reloaded.getSnapshot().inbox).toMatchObject([
      { id: second.id, disposition: "declined" },
    ]);
    expect(reloaded.reset()).toBe(true);
    expect(reloaded.getSnapshot()).toMatchObject({ sponsorId: "", inbox: [], history: [] });
    expect(stored()).toBeNull();
  });

  it("keeps declined requests closed until revocation and removes sponsor access while retaining disposition", async () => {
    const store = createIntroductionStore();
    const record = await submit(store);
    store.setSponsorId("s1");
    await store.sponsorInbox.respond(record.id, "declined");
    const stale = consent(store, "s1");
    expect(await store.services.requestIntroduction("a1", "s1", stale)).toMatchObject({
      code: "ALREADY_REQUESTED",
    });
    expect(await store.services.revokeSponsorConsent("a1", "s1")).toMatchObject({
      data: { disposition: "declined", consent: "revoked" },
    });
    expect(store.getSnapshot().inbox).toEqual([
      {
        id: record.id,
        disposition: "declined",
        consent: "revoked",
        requestedAt: record.requestedAt,
        dispositionAt: expect.any(String),
      },
    ]);
    const before = stored();
    expect(await store.sponsorInbox.respond(record.id, "accepted")).toMatchObject({
      state: "denied",
    });
    expect(await store.sponsorInbox.explain(record.id)).toBeUndefined();
    expect(stored()).toEqual(before);
    expect(await store.services.requestIntroduction("a1", "s1", stale)).toMatchObject({
      code: "CONSENT_REQUIRED",
    });
    expect((await submit(store)).id).not.toBe(record.id);
  });

  it("denies a first sponsor action after pending consent has been revoked", async () => {
    const store = createIntroductionStore();
    const record = await submit(store);
    store.setSponsorId("s1");
    await store.services.revokeSponsorConsent("a1", "s1");
    const before = stored();
    expect(await store.sponsorInbox.respond(record.id, "declined")).toMatchObject({
      state: "denied",
    });
    expect(stored()).toEqual(before);
  });
});

describe("Sponsor relevance feedback", () => {
  async function submit(store: Store, sponsorId = "s1", attendeeId = "a1") {
    store.setAttendeeId(attendeeId);
    const result = await store.services.requestIntroduction(
      attendeeId,
      sponsorId,
      consent(store, sponsorId),
    );
    if (result.state !== "success") throw new Error(result.message);
    return result.data;
  }

  it.each(["submitted", "accepted", "declined"] as const)(
    "rates a consent-active %s request without changing disposition or consent",
    async (disposition) => {
      const store = createIntroductionStore();
      const request = await submit(store);
      store.setSponsorId("s1");
      if (disposition !== "submitted") {
        expect(await store.sponsorInbox.respond(request.id, disposition)).toMatchObject({
          state: "success",
        });
      }
      const before = stored();
      expect(before.requests[0]).not.toHaveProperty("relevanceFeedback");
      expect(await store.sponsorInbox.saveRelevanceFeedback(request.id, "low")).toMatchObject({
        state: "success",
        data: { rating: "low", ratedAt: expect.any(String) },
      });
      const { relevanceFeedback, ...record } = stored().requests[0];
      expect(record).toEqual(before.requests[0]);
      expect(stored().consentEvents).toEqual(before.consentEvents);
      expect(store.getSnapshot().inbox).toMatchObject([{ disposition, relevanceFeedback }]);
      expect((await history(store))[0]).not.toHaveProperty("relevanceFeedback");
    },
  );

  it("keeps one current rating, leaves repeat saves alone and persists updates across reload", async () => {
    const store = createIntroductionStore();
    const request = await submit(store);
    store.setSponsorId("s1");
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-02T19:00:00.000Z"));
      const initial = await store.sponsorInbox.saveRelevanceFeedback(request.id, "high");
      vi.setSystemTime(new Date("2026-12-02T19:01:00.000Z"));
      const same = vi.spyOn(Storage.prototype, "setItem");
      expect(await store.sponsorInbox.saveRelevanceFeedback(request.id, "high")).toEqual(initial);
      expect(same).not.toHaveBeenCalled();
      expect(await store.sponsorInbox.saveRelevanceFeedback(request.id, "somewhat")).toMatchObject({
        state: "success",
        data: { rating: "somewhat", ratedAt: "2026-12-02T19:01:00.000Z" },
      });
      expect(stored().requests).toHaveLength(1);

      const reloaded = createIntroductionStore();
      connect(reloaded);
      reloaded.setSponsorId("s1");
      expect(reloaded.getSnapshot().inbox).toMatchObject([
        {
          id: request.id,
          relevanceFeedback: { rating: "somewhat", ratedAt: "2026-12-02T19:01:00.000Z" },
        },
      ]);
      expect(reloaded.reset()).toBe(true);
      expect(reloaded.getSnapshot().inbox).toEqual([]);
      expect(stored()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("denies invalid ratings, missing requests, other sponsors and revoked access without writing", async () => {
    const store = createIntroductionStore();
    const first = await submit(store);
    const otherSponsor = await submit(store, "s2");
    const otherRequest = await submit(store, "s1", "a2");
    store.setSponsorId("s1");
    await store.sponsorInbox.saveRelevanceFeedback(first.id, "high");
    const before = stored();
    expect(
      await store.sponsorInbox.saveRelevanceFeedback(first.id, "medium" as never),
    ).toMatchObject({
      state: "denied",
      code: "INVALID_RATING",
    });
    for (const id of [otherSponsor.id, "missing"]) {
      expect(await store.sponsorInbox.saveRelevanceFeedback(id, "low")).toMatchObject({
        state: "denied",
        code: "FEEDBACK_UNAVAILABLE",
      });
    }
    store.setSponsorId("s2");
    expect(await store.sponsorInbox.saveRelevanceFeedback(first.id, "low")).toMatchObject({
      state: "denied",
      code: "FEEDBACK_UNAVAILABLE",
    });
    expect(stored()).toEqual(before);
    store.setSponsorId("");
    expect(await store.sponsorInbox.saveRelevanceFeedback(first.id, "low")).toMatchObject({
      state: "denied",
      code: "FEEDBACK_UNAVAILABLE",
    });
    store.setSponsorId("s1");
    expect(store.getSnapshot().inbox.find(({ id }) => id === otherRequest.id)).toHaveProperty(
      "relevanceFeedback",
      undefined,
    );

    store.setAttendeeId("a1");
    await store.services.revokeSponsorConsent("a1", "s1");
    const revoked = stored();
    expect(await store.sponsorInbox.saveRelevanceFeedback(first.id, "low")).toMatchObject({
      state: "denied",
      code: "FEEDBACK_UNAVAILABLE",
    });
    expect(stored()).toEqual(revoked);
    expect(revoked.requests[0].relevanceFeedback).toEqual(before.requests[0].relevanceFeedback);
    const sponsorView = store.getSnapshot().inbox.find(({ id }) => id === first.id);
    expect(sponsorView).toMatchObject({ consent: "revoked" });
    expect(sponsorView).not.toHaveProperty("relevanceFeedback");
    expect(sponsorView).not.toHaveProperty("contact");
  });

  it("reads version-two history as unrated and writes version three only after a successful update", async () => {
    const original = createIntroductionStore();
    const first = await submit(original);
    const second = await submit(original, "s2");
    original.setSponsorId("s1");
    await original.sponsorInbox.respond(first.id, "accepted");
    original.setSponsorId("s2");
    await original.sponsorInbox.respond(second.id, "declined");
    await original.services.revokeSponsorConsent("a1", "s2");

    const legacy = { ...stored(), version: 2 };
    localStorage.setItem(INTRODUCTION_STORAGE_KEY, JSON.stringify(legacy));
    const store = createIntroductionStore();
    connect(store);
    store.setSponsorId("s1");
    expect(store.getSnapshot().inbox).toMatchObject([
      {
        id: first.id,
        disposition: "accepted",
        relevanceFeedback: undefined,
      },
    ]);
    expect(stored()).toEqual(legacy);
    const result = await store.sponsorInbox.saveRelevanceFeedback(first.id, "high");
    if (result.state !== "success") throw new Error(result.message);
    expect(stored()).toEqual({
      ...legacy,
      version: 3,
      requests: [{ ...legacy.requests[0], relevanceFeedback: result.data }, legacy.requests[1]],
    });
  });
});
