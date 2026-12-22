import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY } from "../demoData";
import { STORE_OUTBOX, STORE_QUARANTINE, STORE_META, META_MATCH_CREATED_AT, idbPut, resetOvrDb } from "../idb";
import {
  DETAIL_POSITIONS_KEY,
  ROLE_TICKET_KEY,
  SPEAKER_QUEUE_KEY,
  clientStoresAreEmpty,
  purgeClientMatchStores,
  runClientRetention,
  runClientRetentionOnStartup,
} from "./clientRetention";
import { CLIENT_AFTER_SUBMIT_MS, CLIENT_HARD_LIMIT_MS } from "../domain/retention";

async function fillStores(): Promise<void> {
  localStorage.setItem(STORAGE_KEY, "{\"demo\":true}");
  localStorage.setItem(DETAIL_POSITIONS_KEY, "VB");
  localStorage.setItem(ROLE_TICKET_KEY, "ticket");
  localStorage.setItem(SPEAKER_QUEUE_KEY, "[]");
  await idbPut(STORE_OUTBOX, { id: "e1", status: "pending" });
  await idbPut(STORE_QUARANTINE, { id: "q1", raw: "{}", reason: "test", source: "localStorage", key: STORAGE_KEY, quarantinedAt: 1 });
}

describe("klientgallring", () => {
  beforeEach(async () => {
    localStorage.clear();
    await resetOvrDb();
  });

  it("3 signerad gallringssignal tömmer alla lager", async () => {
    await fillStores();
    const purged = await runClientRetention({
      nowMs: 1_000,
      clientMatchStartMs: 0,
      hubMatchStartMs: 0,
      signedAndSubmittedAtMs: null,
      signedPurgeSignal: true,
    });
    expect(purged).toBe(true);
    expect(await clientStoresAreEmpty()).toBe(true);
  });

  it("3g inskickat utan signal tömmer efter 72 h + 1 min och inte vid 71 h 59 min", async () => {
    const submitted = Date.parse("2026-12-10T12:00:00.000Z");
    await fillStores();
    const early = await runClientRetention({
      nowMs: submitted + CLIENT_AFTER_SUBMIT_MS - 60_000,
      clientMatchStartMs: submitted,
      hubMatchStartMs: submitted,
      signedAndSubmittedAtMs: submitted,
      signedPurgeSignal: false,
    });
    expect(early).toBe(false);
    expect(await clientStoresAreEmpty()).toBe(false);

    const late = await runClientRetention({
      nowMs: submitted + CLIENT_AFTER_SUBMIT_MS + 60_000,
      clientMatchStartMs: submitted,
      hubMatchStartMs: submitted,
      signedAndSubmittedAtMs: submitted,
      signedPurgeSignal: false,
    });
    expect(late).toBe(true);
    expect(await clientStoresAreEmpty()).toBe(true);
  });

  it("3b 7 d + 1 min efter match_ready tömmer klienten", async () => {
    const ready = Date.parse("2026-12-02T10:00:00.000Z");
    await fillStores();
    const purged = await runClientRetention({
      nowMs: ready + CLIENT_HARD_LIMIT_MS + 60_000,
      clientMatchStartMs: ready,
      hubMatchStartMs: ready,
      signedAndSubmittedAtMs: null,
      signedPurgeSignal: false,
    });
    expect(purged).toBe(true);
    expect(await clientStoresAreEmpty()).toBe(true);
  });

  it("4 osignerad signal tömmer ingenting", async () => {
    await fillStores();
    const purged = await runClientRetention({
      nowMs: 1_000,
      clientMatchStartMs: 0,
      hubMatchStartMs: 0,
      signedAndSubmittedAtMs: null,
      signedPurgeSignal: false,
    });
    expect(purged).toBe(false);
    await purgeClientMatchStores();
  });

  it("P9-1 sparad match äldre än 7 dagar töms vid uppstart", async () => {
    await fillStores();
    const created = Date.now() - (CLIENT_HARD_LIMIT_MS + 60_000);
    await idbPut(STORE_META, created, META_MATCH_CREATED_AT);
    const purged = await runClientRetentionOnStartup(Date.now());
    expect(purged).toBe(true);
    expect(await clientStoresAreEmpty()).toBe(true);
  });

  it("P9-3 tomhetskontroll kräver att kv och meta också är tomma", async () => {
    await fillStores();
    await purgeClientMatchStores();
    expect(await clientStoresAreEmpty()).toBe(true);
  });
});
