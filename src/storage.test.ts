import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY, makeInitialState } from "./demoData";
import { KV_MATCH_STATE, STORE_KV, idbGet } from "./idb";
import { deriveClockRunningFromLog, type MatchEvent } from "./matchLogic";
import { listQuarantine } from "./quarantine";
import {
  QUARANTINE_KEY,
  forgetStorageCacheForTests,
  getStorageWriteError,
  initStorage,
  loadMatch,
  resetPersistedMatch,
  resetStorageForTests,
  saveState,
  storageTestHooks,
  whenStorageIdle,
} from "./storage";

describe("lagring", () => {
  beforeEach(async () => {
    await resetStorageForTests();
  });

  it("skriver inte över originalet när JSON är korrupt", async () => {
    const broken = "{inte json";
    localStorage.setItem(STORAGE_KEY, broken);
    await initStorage();
    const loaded = loadMatch();
    expect(loaded.persist).toBe(false);
    expect(loaded.error).toMatch(/karantän/);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(broken);
    expect(localStorage.getItem(QUARANTINE_KEY)).toBe(broken);
    expect(loaded.state.events).toEqual([]);
    saveState(makeInitialState());
    await whenStorageIdle();
    expect(localStorage.getItem(STORAGE_KEY)).toBe(broken);
    expect(await idbGet(STORE_KV, KV_MATCH_STATE)).toBeUndefined();
  });

  it("skriver inte över originalet när migreringen misslyckas", async () => {
    const raw = JSON.stringify({
      period: "P1",
      clockSec: 1200,
      events: [{ id: "ev_x", type: "goal", period: "P1", timeStr: "01:00", synced: true }],
    });
    localStorage.setItem(STORAGE_KEY, raw);
    await initStorage();
    const loaded = loadMatch();
    expect(loaded.persist).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(localStorage.getItem(QUARANTINE_KEY)).toBe(raw);
    expect((await listQuarantine())[0]?.raw).toBe(raw);
  });

  it("skriver inte över originalet när version 2 saknar ett krävt fält", async () => {
    const raw = JSON.stringify({ ...makeInitialState(), otSkaters: undefined });
    localStorage.setItem(STORAGE_KEY, raw);
    await initStorage();
    const loaded = loadMatch();
    expect(loaded.persist).toBe(false);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(localStorage.getItem(QUARANTINE_KEY)).toBe(raw);
  });

  it("migrerar ett v1-läge med penSnapshot och laddar om det utan karantän", async () => {
    const base = makeInitialState();
    const v1 = {
      schemaversion: 1,
      period: "P1",
      clockSec: 1100,
      homeLineup: base.homeLineup,
      awayLineup: base.awayLineup,
      homeLocked: true,
      awayLocked: true,
      homeGoalie: 1,
      awayGoalie: 35,
      events: [
        {
          id: "ev_adjust",
          type: "clock",
          team: "home",
          period: "P1",
          timeStr: "01:40",
          fromSec: 1200,
          toSec: 1100,
          clockKind: "adjust",
          synced: true,
          penSnapshot: [
            {
              id: "pen_old",
              eventId: "ev_pen",
              team: "away",
              playerNo: 10,
              minutes: 2,
              offence: "Hakning",
              remainingSec: 80,
              countsShorthanded: true,
            },
          ],
        },
      ],
      activePenalties: [],
      offlineSim: false,
      lastSyncText: "Ej skickad ännu (demo)",
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(v1));
    await initStorage();
    const first = loadMatch();
    expect(first.persist).toBe(true);
    expect(first.error).toBeNull();
    expect(first.state.schemaversion).toBe(2);
    expect(first.state.events[0]?.penSnapshot?.[0]?.serving).toBe(true);
    saveState(first.state);
    await whenStorageIdle();
    await forgetStorageCacheForTests();
    await initStorage();
    const second = loadMatch();
    expect(second.persist).toBe(true);
    expect(second.error).toBeNull();
    expect(localStorage.getItem(QUARANTINE_KEY)).toBeNull();
    expect(second.state.events[0]?.penSnapshot?.[0]?.serving).toBe(true);
  });

  it("lägger en sparad klockkorrigering utan actorRole eller recordedAt i karantän", async () => {
    const base = makeInitialState();
    const correction = {
      id: "ev_correct",
      type: "clock",
      team: "home",
      period: "P1",
      timeStr: "00:00",
      fromSec: 1100,
      toSec: 1200,
      clockKind: "correct",
      correctsEventId: "ev_adjust",
      synced: true,
      schemaversion: 2,
    };
    const missingRole = JSON.stringify({
      ...base,
      events: [correction],
    });
    localStorage.setItem(STORAGE_KEY, missingRole);
    await initStorage();
    const withoutRole = loadMatch();
    expect(withoutRole.persist).toBe(false);
    expect(withoutRole.error).toMatch(/karantän/);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(missingRole);
    expect(localStorage.getItem(QUARANTINE_KEY)).toBe(missingRole);

    await resetStorageForTests();
    const missingRecordedAt = JSON.stringify({
      ...base,
      events: [{ ...correction, actorRole: "tidtagare" }],
    });
    localStorage.setItem(STORAGE_KEY, missingRecordedAt);
    await initStorage();
    const withoutRecordedAt = loadMatch();
    expect(withoutRecordedAt.persist).toBe(false);
    expect(withoutRecordedAt.error).toMatch(/karantän/);
    expect(localStorage.getItem(STORAGE_KEY)).toBe(missingRecordedAt);
    expect(localStorage.getItem(QUARANTINE_KEY)).toBe(missingRecordedAt);
  });

  it("visar skrivfel i stället för att svälja QuotaExceededError", async () => {
    await initStorage();
    const originalPersist = storageTestHooks.persist;
    storageTestHooks.persist = async () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    try {
      saveState(makeInitialState());
      await whenStorageIdle();
      expect(getStorageWriteError()).toMatch(/full/);
    } finally {
      storageTestHooks.persist = originalPersist;
    }
  });

  it("tar bort trasigt original först när karantänkopian är verifierad", async () => {
    const broken = "{inte json";
    localStorage.setItem(STORAGE_KEY, broken);
    await initStorage();
    expect(loadMatch().persist).toBe(false);

    await resetPersistedMatch();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(QUARANTINE_KEY)).toBe(broken);
    expect((await listQuarantine())[0]?.raw).toBe(broken);

    await forgetStorageCacheForTests();
    await initStorage();
    expect(loadMatch().persist).toBe(true);
    expect(loadMatch().error).toBeNull();
  });

  it("behåller en gående klocklogg från IndexedDB så att återställningsstoppet kan loggas vid omladdning", async () => {
    await initStorage();
    const start: MatchEvent = {
      id: "ev_start",
      type: "clock",
      team: "home",
      period: "P1",
      timeStr: "00:00",
      clockKind: "start",
      fromSec: 1200,
      toSec: 1200,
      synced: true,
    };
    const running = { ...makeInitialState(), role: "tidtagare" as const, events: [start] };
    saveState(running);
    await whenStorageIdle();
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();

    await forgetStorageCacheForTests();
    await initStorage();
    const reloaded = loadMatch();
    expect(reloaded.persist).toBe(true);
    expect(reloaded.error).toBeNull();
    expect(reloaded.state.events[0]?.id).toBe("ev_start");
    expect(deriveClockRunningFromLog(reloaded.state.events)).toBe(true);

    const stopped: MatchEvent = {
      id: "ev_recovery",
      type: "clock",
      team: "home",
      period: "P1",
      timeStr: "00:00",
      clockKind: "stop",
      fromSec: 1200,
      toSec: 1200,
      reason: "recovery",
      actorRole: "tidtagare",
      synced: true,
    };
    saveState({ ...reloaded.state, events: [stopped, ...reloaded.state.events] });
    await whenStorageIdle();
    await forgetStorageCacheForTests();
    await initStorage();
    const afterStop = loadMatch();
    expect(afterStop.state.events[0]?.reason).toBe("recovery");
    expect(deriveClockRunningFromLog(afterStop.state.events)).toBe(false);
  });

  it("sparar bara när inläsningen lyckats", async () => {
    await initStorage();
    const fresh = makeInitialState();
    saveState(fresh);
    await whenStorageIdle();
    const loaded = loadMatch();
    expect(loaded.persist).toBe(true);
    expect(loaded.state.schemaversion).toBe(fresh.schemaversion);
  });
});
