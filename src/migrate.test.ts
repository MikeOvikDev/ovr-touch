import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY, makeInitialState } from "./demoData";
import { KV_MATCH_STATE, STORE_KV, idbGet } from "./idb";
import { loadOrMigrateState } from "./migrate";
import { listOutbox } from "./outbox";
import { SCHEMA_VERSION } from "./schema";
import {
  forgetStorageCacheForTests,
  initStorage,
  loadState,
  resetStorageForTests,
  saveState,
  whenStorageIdle,
} from "./storage";

describe("migrering från localStorage till IndexedDB", () => {
  beforeEach(async () => {
    await resetStorageForTests();
  });

  it("flyttar sparat demoläge och tar bort localStorage-nyckeln efter lyckad skrivning", async () => {
    const fallback = makeInitialState();
    const legacy = {
      period: "P2",
      clockSec: 600,
      homeLineup: fallback.homeLineup,
      awayLineup: fallback.awayLineup,
      homeLocked: true,
      awayLocked: true,
      homeGoalie: 1,
      awayGoalie: 35,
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
      activePenalties: [],
      offlineSim: true,
      lastSyncText: "Offline-kö (väntar på nät)",
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const result = await loadOrMigrateState();
    expect(result.migratedFromLocalStorage).toBe(true);
    expect(result.state.schemaversion).toBe(SCHEMA_VERSION);
    expect(result.state.period).toBe("P2");
    expect(result.state.clockSec).toBe(600);
    expect(result.state.events[0]).toMatchObject({
      id: "ev_legacy_goal",
      timeStr: "03:12",
      playerNo: 11,
      synced: false,
    });
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    const stored = await idbGet<unknown>(STORE_KV, KV_MATCH_STATE);
    expect(stored).toBeTruthy();

    const outbox = await listOutbox();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]?.id).toBe("ev_legacy_goal");
    expect(outbox[0]?.status).toBe("pending");
  });

  it("läser IndexedDB först och migrerar inte om databasen redan har läge", async () => {
    await initStorage();
    const first = makeInitialState();
    first.period = "P3";
    first.clockSec = 42;
    saveState(first);
    await whenStorageIdle();

    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...makeInitialState(), period: "OT", clockSec: 9, events: [], activePenalties: [] })
    );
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
  });

  it("initStorage gör loadState synkront efter migrering", async () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...makeInitialState(),
        period: "P2",
        clockSec: 111,
        role: "ovr",
      })
    );
    await initStorage();
    expect(loadState().period).toBe("P2");
    expect(loadState().clockSec).toBe(111);
    expect(loadState().role).toBe("ovr");
  });

  it("gallrar utkorgen när sparat läge är signerat och lagledarna har bekräftat", async () => {
    await initStorage();
    const state = makeInitialState();
    state.events = [
      {
        id: "01900000-0000-7000-8000-000000000001",
        type: "goal",
        team: "home",
        period: "P1",
        timeStr: "01:00",
        playerNo: 9,
        synced: true,
      },
    ];
    saveState(state);
    await whenStorageIdle();
    expect(await listOutbox()).toHaveLength(1);

    state.approve = { home: true, away: true };
    state.signedAt = "21:15";
    saveState({ ...state });
    await whenStorageIdle();
    expect(await listOutbox()).toHaveLength(0);
  });
});
