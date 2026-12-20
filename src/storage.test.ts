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

  it("sparar bara när inläsningen lyckats", () => {
    const fresh = makeInitialState();
    saveState(fresh);
    const loaded = loadMatch();
    expect(loaded.persist).toBe(true);
    expect(loaded.state.schemaversion).toBe(fresh.schemaversion);
  });
});
