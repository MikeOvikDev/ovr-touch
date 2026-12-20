import { describe, expect, it } from "vitest";
import { makeInitialState } from "./demoData";
import { validateStoredState } from "./storageValidate";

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
    if (!result.ok) expect(result.reason).toMatch(/lag/);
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
});
