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
      version: 1,
      requests: [
        {
          id: result.data.id,
          attendeeId: "a1",
          sponsorId: "s1",
          requestedAt: result.data.requestedAt,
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
      data: { sponsorId: "s1", status: "revoked" },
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
    expect((await history(store)).map(({ sponsorId, status }) => [sponsorId, status])).toEqual([
      ["s1", "requested"],
      ["s2", "requested"],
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
    expect(await history(store)).toMatchObject([{ status: "requested" }]);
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
      { attendeeId: "a1", status: "requested" },
    ]);
    reloaded.setAttendeeId("a2");
    expect(reloaded.getSnapshot().history).toEqual(await history(reloaded, "a2"));
    expect(reloaded.getSnapshot().history).toMatchObject([{ attendeeId: "a2", status: "revoked" }]);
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

  it.each(["{", '{"version":2,"requests":[],"consentEvents":[]}'])(
    "loads malformed or unsupported history safely",
    async (raw) => {
      localStorage.setItem(INTRODUCTION_STORAGE_KEY, raw);
      const store = createIntroductionStore();
      connect(store);
      expect(await history(store)).toEqual([]);
      expect(
        await store.services.requestIntroduction("a1", "s1", consent(store, "s1")),
      ).toMatchObject({
        state: "success",
      });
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
    expect(await history(store)).toMatchObject([{ status: "requested" }]);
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
