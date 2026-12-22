import { describe, expect, it } from "vitest";
import { makeInitialState } from "./demoData";
import { migratedStateMatches, validateStoredState } from "./storageValidate";

describe("validateStoredState", () => {
  it("godkänner komplett demoläge och kända äldre alias", () => {
    const raw = {
      ...makeInitialState(),
      events: [
        {
          id: "ev_legacy",
          type: "goal",
          team: "away",
          period: "P1",
          time: "01:02",
          player: 10,
          synced: true,
        },
      ],
    };
    const result = validateStoredState(raw);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.state.events[0]).toMatchObject({ timeStr: "01:02", playerNo: 10, team: "away" });
    }
  });

  it("avvisar händelse utan lag i stället för att fylla i home", () => {
    const raw = {
      ...makeInitialState(),
      events: [{ id: "ev_x", type: "shot", period: "P1", timeStr: "00:10", synced: false }],
    };
    const result = validateStoredState(raw);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toMatch(/händelser/);
  });

  it("avvisar post där en händelse skulle ha filtrerats bort", () => {
    const raw = {
      ...makeInitialState(),
      events: [
        { id: "ev_ok", type: "timeout", team: "home", period: "P1", timeStr: "00:10", synced: true },
        { type: "goal", team: "home", period: "P1", timeStr: "00:11", synced: true },
      ],
    };
    expect(validateStoredState(raw).ok).toBe(false);
  });

  it("avvisar händelse utan synced i stället för att fylla i true", () => {
    const raw = {
      ...makeInitialState(),
      events: [{ id: "ev_x", type: "timeout", team: "home", period: "P1", timeStr: "00:10" }],
    };
    expect(validateStoredState(raw).ok).toBe(false);
  });

  it("avvisar händelse utan tid i stället för att fylla i 00:00", () => {
    const raw = {
      ...makeInitialState(),
      events: [{ id: "ev_x", type: "timeout", team: "home", period: "P1", synced: true }],
    };
    expect(validateStoredState(raw).ok).toBe(false);
  });

  it("avvisar ogiltig schemaversion som inte är ett heltal i intervallet", () => {
    expect(validateStoredState({ ...makeInitialState(), schemaversion: 1.5 }).ok).toBe(false);
    expect(validateStoredState({ ...makeInitialState(), schemaversion: -1 }).ok).toBe(false);
    expect(validateStoredState({ ...makeInitialState(), schemaversion: 99 }).ok).toBe(false);
  });

  it("kräver att hela det normaliserade matchläget stämmer vid verifiering", () => {
    const expected = makeInitialState();
    const same = validateStoredState(expected);
    expect(same.ok).toBe(true);
    if (!same.ok) return;
    expect(migratedStateMatches(expected, same.state)).toBe(true);
    expect(migratedStateMatches(expected, { ...same.state, lastSyncText: "annan text" })).toBe(false);
    expect(migratedStateMatches(expected, { ...same.state, homeLocked: false })).toBe(false);
  });

  it("avvisar ofullständigt läge utan laguppställning", () => {
    const raw = { ...makeInitialState() } as Record<string, unknown>;
    delete raw.homeLineup;
    expect(validateStoredState(raw).ok).toBe(false);
  });
});
