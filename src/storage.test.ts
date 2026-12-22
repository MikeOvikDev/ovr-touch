import { beforeEach, describe, expect, it } from "vitest";
import { STORAGE_KEY, makeInitialState } from "./demoData";
import { QUARANTINE_KEY, loadMatch, saveState } from "./storage";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem(key: string) {
      return data.has(key) ? data.get(key)! : null;
    },
    setItem(key: string, value: string) {
      data.set(key, value);
    },
    removeItem(key: string) {
      data.delete(key);
    },
  };
}

describe("lagring", () => {
  beforeEach(() => {
    const localStorage = memoryStorage();
    Object.defineProperty(globalThis, "window", {
      value: { localStorage },
      configurable: true,
    });
  });

  it("skriver inte över originalet när JSON är korrupt", () => {
    const broken = "{inte json";
    window.localStorage.setItem(STORAGE_KEY, broken);
    const loaded = loadMatch();
    expect(loaded.persist).toBe(false);
    expect(loaded.error).toMatch(/karantän/);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(broken);
    expect(window.localStorage.getItem(QUARANTINE_KEY)).toBe(broken);
    expect(loaded.state.events).toEqual([]);
  });

  it("skriver inte över originalet när migreringen misslyckas", () => {
    const raw = JSON.stringify({
      period: "P1",
      clockSec: 1200,
      events: [{ id: "ev_x", type: "goal", period: "P1", timeStr: "01:00", synced: true }],
    });
    window.localStorage.setItem(STORAGE_KEY, raw);
    const loaded = loadMatch();
    expect(loaded.persist).toBe(false);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(window.localStorage.getItem(QUARANTINE_KEY)).toBe(raw);
  });

  it("skriver inte över originalet när version 2 saknar ett krävt fält", () => {
    const raw = JSON.stringify({ ...makeInitialState(), otSkaters: undefined });
    window.localStorage.setItem(STORAGE_KEY, raw);
    const loaded = loadMatch();
    expect(loaded.persist).toBe(false);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(raw);
    expect(window.localStorage.getItem(QUARANTINE_KEY)).toBe(raw);
  });

  it("migrerar ett v1-läge med penSnapshot och laddar om det utan karantän", () => {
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
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(v1));
    const first = loadMatch();
    expect(first.persist).toBe(true);
    expect(first.error).toBeNull();
    expect(first.state.schemaversion).toBe(2);
    expect(first.state.events[0]?.penSnapshot?.[0]?.serving).toBe(true);
    saveState(first.state);
    const second = loadMatch();
    expect(second.persist).toBe(true);
    expect(second.error).toBeNull();
    expect(window.localStorage.getItem(QUARANTINE_KEY)).toBeNull();
    expect(second.state.events[0]?.penSnapshot?.[0]?.serving).toBe(true);
  });

  it("lägger en sparad klockkorrigering utan actorRole eller recordedAt i karantän", () => {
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
    window.localStorage.setItem(STORAGE_KEY, missingRole);
    const withoutRole = loadMatch();
    expect(withoutRole.persist).toBe(false);
    expect(withoutRole.error).toMatch(/karantän/);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(missingRole);
    expect(window.localStorage.getItem(QUARANTINE_KEY)).toBe(missingRole);

    const missingRecordedAt = JSON.stringify({
      ...base,
      events: [{ ...correction, actorRole: "tidtagare" }],
    });
    window.localStorage.setItem(STORAGE_KEY, missingRecordedAt);
    window.localStorage.removeItem(QUARANTINE_KEY);
    const withoutRecordedAt = loadMatch();
    expect(withoutRecordedAt.persist).toBe(false);
    expect(withoutRecordedAt.error).toMatch(/karantän/);
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(missingRecordedAt);
    expect(window.localStorage.getItem(QUARANTINE_KEY)).toBe(missingRecordedAt);
  });

  it("sparar bara när inläsningen lyckats", () => {
    const fresh = makeInitialState();
    saveState(fresh);
    const loaded = loadMatch();
    expect(loaded.persist).toBe(true);
    expect(loaded.state.schemaversion).toBe(fresh.schemaversion);
  });
});
