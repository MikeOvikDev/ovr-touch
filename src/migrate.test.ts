import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY, makeInitialState } from "./demoData";
import { KV_MATCH_STATE, STORE_KV, idbGet, idbPut } from "./idb";
import {
  NOTICE_QUARANTINE,
  NOTICE_VERIFY_FAILED,
  loadOrMigrateState,
  migrationTestHooks,
} from "./migrate";
import { listOutbox } from "./outbox";
import { listQuarantine } from "./quarantine";
import { SCHEMA_VERSION } from "./schema";
import {
  forgetStorageCacheForTests,
  getStorageNotice,
  initStorage,
  loadState,
  resetStorageForTests,
  saveState,
  whenStorageIdle,
} from "./storage";
import type { DemoState } from "./types";

function completeState(patch: Partial<DemoState> = {}): DemoState {
  return { ...makeInitialState(), ...patch };
}

describe("migrering från localStorage till IndexedDB", () => {
  beforeEach(async () => {
    await resetStorageForTests();
    migrationTestHooks.readMatchState = async () => idbGet<unknown>(STORE_KV, KV_MATCH_STATE);
  });

  afterEach(() => {
    migrationTestHooks.readMatchState = async () => idbGet<unknown>(STORE_KV, KV_MATCH_STATE);
  });

  it("migrerar giltigt läge och raderar localStorage först efter verifierad återläsning", async () => {
    const legacy = {
      ...completeState({
        period: "P2",
        clockSec: 600,
        offlineSim: true,
        lastSyncText: "Offline-kö (väntar på nät)",
      }),
      events: [
        {
          id: "ev_legacy_goal",
          type: "goal",
          team: "home",
          period: "P2",
          time: "03:12",
          player: 11,
          synced: false,
        },
      ],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const result = await loadOrMigrateState();
    expect(result.migratedFromLocalStorage).toBe(true);
    expect(result.quarantined).toBe(false);
    expect(result.notice).toBeNull();
    expect(result.state.schemaversion).toBe(SCHEMA_VERSION);
    expect(result.state.period).toBe("P2");
    expect(result.state.events[0]).toMatchObject({
      id: "ev_legacy_goal",
      timeStr: "03:12",
      playerNo: 11,
      synced: false,
    });
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    const stored = await idbGet<unknown>(STORE_KV, KV_MATCH_STATE);
    expect(stored).toBeTruthy();
    expect(await listOutbox()).toHaveLength(1);
  });

  it("behåller originalet om återläsningen inte går att verifiera", async () => {
    const original = JSON.stringify(completeState({ period: "P2", clockSec: 500 }));
    localStorage.setItem(STORAGE_KEY, original);
    migrationTestHooks.readMatchState = async () => ({ trasig: true });

    const result = await loadOrMigrateState();
    expect(result.migratedFromLocalStorage).toBe(false);
    expect(result.notice).toBe(NOTICE_VERIFY_FAILED);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(original);
  });

  it("läser IndexedDB när localStorage redan är borta efter verifierad migrering", async () => {
    await initStorage();
    saveState(completeState({ period: "P3", clockSec: 42 }));
    await whenStorageIdle();
    await forgetStorageCacheForTests();

    const result = await loadOrMigrateState();
    expect(result.migratedFromLocalStorage).toBe(false);
    expect(result.state.period).toBe("P3");
    expect(result.state.clockSec).toBe(42);
  });

  it("startar från initialläge när varken IndexedDB eller localStorage har data", async () => {
    const result = await loadOrMigrateState();
    expect(result.migratedFromLocalStorage).toBe(false);
    expect(result.state.events).toEqual([]);
    expect(result.state.period).toBe("P1");
    expect(result.notice).toBeNull();
  });

  it("initStorage gör loadState synkront efter migrering", async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(completeState({ period: "P2", clockSec: 111, role: "ovr" })));
    await initStorage();
    expect(loadState().period).toBe("P2");
    expect(loadState().clockSec).toBe(111);
    expect(loadState().role).toBe("ovr");
    expect(getStorageNotice()).toBeNull();
  });

  it("gallrar utkorgen när sparat läge är signerat och lagledarna har bekräftat", async () => {
    await initStorage();
    const state = completeState({
      events: [
        {
          id: "01900000-0000-7000-8000-000000000001",
          type: "goal",
          team: "home",
          period: "P1",
          timeStr: "01:00",
          playerNo: 9,
          synced: true,
        },
      ],
    });
    saveState(state);
    await whenStorageIdle();
    expect(await listOutbox()).toHaveLength(1);

    saveState({ ...state, approve: { home: true, away: true }, signedAt: "21:15" });
    await whenStorageIdle();
    expect(await listOutbox()).toHaveLength(0);
  });
});

describe("karantän vid ogiltig migrering", () => {
  beforeEach(async () => {
    await resetStorageForTests();
  });

  it("lägger ogiltig JSON i karantän, behåller originalet och sätter ett meddelande", async () => {
    const raw = "{inte json";
    localStorage.setItem(STORAGE_KEY, raw);

    const result = await loadOrMigrateState();
    expect(result.quarantined).toBe(true);
    expect(result.notice).toContain(NOTICE_QUARANTINE);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);

    const rows = await listQuarantine();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.raw).toBe(raw);
    expect(rows[0]?.source).toBe("localStorage");
  });

  it("fyller inte i saknade fält och filtrerar inte bort ogiltiga händelser", async () => {
    const incomplete = {
      period: "P2",
      clockSec: 600,
      events: [
        {
          id: "ev_ok",
          type: "goal",
          team: "home",
          period: "P2",
          timeStr: "03:12",
          synced: false,
        },
        {
          id: "ev_bad",
          type: "goal",
          period: "P2",
          timeStr: "04:00",
          synced: false,
        },
      ],
    };
    const raw = JSON.stringify(incomplete);
    localStorage.setItem(STORAGE_KEY, raw);

    const result = await loadOrMigrateState();
    expect(result.quarantined).toBe(true);
    expect(result.migratedFromLocalStorage).toBe(false);
    expect(result.notice).toContain(NOTICE_QUARANTINE);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(result.state.events).toEqual([]);

    const rows = await listQuarantine();
    expect(rows[0]?.raw).toBe(raw);
    expect(await idbGet(STORE_KV, KV_MATCH_STATE)).toBeUndefined();
  });

  it("karantänmärker IndexedDB-post som inte klarar strikt läsning utan att radera den", async () => {
    const broken = { period: "P1", clockSec: 10 };
    await idbPut(STORE_KV, broken, KV_MATCH_STATE);

    const result = await loadOrMigrateState();
    expect(result.quarantined).toBe(true);
    expect(result.notice).toContain(NOTICE_QUARANTINE);
    expect(await idbGet(STORE_KV, KV_MATCH_STATE)).toEqual(broken);
    expect((await listQuarantine())[0]?.source).toBe("indexeddb");
  });

  it("visar meddelandet via initStorage när originalet karantänmärks", async () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ clockSec: 1 }));
    await initStorage();
    expect(getStorageNotice()).toContain("karantän");
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull();
  });

  it("karantänmärker post med ogiltig schemaversion och lämnar originalet", async () => {
    const raw = JSON.stringify({ ...makeInitialState(), schemaversion: 99 });
    localStorage.setItem(STORAGE_KEY, raw);
    const result = await loadOrMigrateState();
    expect(result.quarantined).toBe(true);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(await idbGet(STORE_KV, KV_MATCH_STATE)).toBeUndefined();
  });

  it("karantänmärker händelse utan synced och fyller inte i värdet", async () => {
    const raw = JSON.stringify({
      ...makeInitialState(),
      events: [{ id: "ev_x", type: "timeout", team: "home", period: "P1", timeStr: "00:10" }],
    });
    localStorage.setItem(STORAGE_KEY, raw);
    const result = await loadOrMigrateState();
    expect(result.quarantined).toBe(true);
    expect(result.state.events).toEqual([]);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
  });

  it("sparar inte över originalet efter misslyckad inläsning", async () => {
    const raw = "{trasig";
    localStorage.setItem(STORAGE_KEY, raw);
    await initStorage();
    saveState(makeInitialState());
    await whenStorageIdle();
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(await idbGet(STORE_KV, KV_MATCH_STATE)).toBeUndefined();
  });
});
