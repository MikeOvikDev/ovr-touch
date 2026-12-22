import { describe, expect, it } from "vitest";
import { makeInitialState } from "./demoData";
import {
  computeGameSituation,
  computeMatchStats,
  elapsedTimeStr,
  goalAttackedSide,
  type MatchEvent,
} from "./matchLogic";
import { replayActions, type MatchAction } from "./reducer";

/**
 * Röktest: en kort matchsekvens genom reducern ska ge samma ställning,
 * spelsituation och periodläge som den utbrutna matchlogiken.
 */
describe("rök före och efter modularisering", () => {
  it("behåller mål, utvisning, klocka och periodbyte", () => {
    const lengths = { periodLen: 20 * 60, otLen: 5 * 60 };
    const goal: MatchEvent = {
      id: "ev_goal",
      type: "goal",
      team: "home",
      period: "P1",
      timeStr: elapsedTimeStr("P1", 20 * 60 - 3, lengths),
      playerNo: 7,
      assist1: null,
      assist2: null,
      gs: computeGameSituation("home", []),
      eng: false,
      plusLine: 1,
      minusLine: 1,
      side: goalAttackedSide("home", "P1", "sekretariat", 3, null),
      synced: true,
    };
    const actions: MatchAction[] = [
      { type: "choose_role", role: "ovr" },
      {
        type: "start_match",
        event: {
          id: "ev_start",
          type: "pause",
          team: "home",
          period: "P1",
          timeStr: "00:00",
          note: "Match startad",
          synced: true,
        },
      },
      { type: "clock_tick" },
      { type: "clock_tick" },
      { type: "clock_tick" },
      { type: "confirm_goal", event: goal, lastSyncText: "Synkad (demo) kl. 12:00" },
      {
        type: "confirm_penalty",
        lastSyncText: "Synkad (demo) kl. 12:00",
        event: {
          id: "ev_pen",
          type: "penalty",
          team: "away",
          period: "P1",
          timeStr: goal.timeStr,
          playerNo: 10,
          minutes: 2,
          offence: "Hakning",
          synced: true,
        },
        penalty: {
          id: "pen_ev_pen",
          eventId: "ev_pen",
          team: "away",
          playerNo: 10,
          minutes: 2,
          offence: "Hakning",
          remainingSec: 120,
          countsShorthanded: true,
        },
      },
    ];

    const state = replayActions(makeInitialState(), actions);
    const stats = computeMatchStats(state.events, "sekretariat", 3, null);

    expect(state.phase).toBe("match");
    expect(state.clockSec).toBe(20 * 60 - 3);
    expect(goal.timeStr).toBe("00:03");
    expect(goal.side).toBe("bortre");
    expect(goal.gs).toBe("EQ");
    expect(stats.homeGoals).toBe(1);
    expect(stats.awayGoals).toBe(0);
    expect(state.activePenalties).toHaveLength(1);
    expect(computeGameSituation("home", state.activePenalties)).toBe("PP1");

    const afterPeriod = replayActions(state, [{ type: "change_period", period: "P2" }]);
    expect(afterPeriod.period).toBe("P2");
    expect(afterPeriod.clockSec).toBe(20 * 60);
    expect(computeMatchStats(afterPeriod.events, "sekretariat", 3, null).homeGoals).toBe(1);
  });
});
