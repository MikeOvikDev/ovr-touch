import { describe, expect, it } from "vitest";
import { makeInitialState } from "./demoData";
import { computeMatchStats, type MatchEvent } from "./matchLogic";
import { replayActions, type MatchAction } from "./reducer";

/** Fast händelsesekvens för D5: samma indata ska ge samma protokoll. */
const GOLDEN_ACTIONS: MatchAction[] = [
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
  {
    type: "confirm_goal",
    lastSyncText: "Synkad (demo) kl. 12:00",
    event: {
      id: "ev_goal_home",
      type: "goal",
      team: "home",
      period: "P1",
      timeStr: "00:03",
      playerNo: 7,
      assist1: null,
      assist2: null,
      gs: "EQ",
      eng: false,
      plusLine: 1,
      minusLine: 1,
      side: "bortre",
      synced: true,
    } satisfies MatchEvent,
  },
  {
    type: "confirm_penalty",
    lastSyncText: "Synkad (demo) kl. 12:00",
    event: {
      id: "ev_pen_away",
      type: "penalty",
      team: "away",
      period: "P1",
      timeStr: "00:03",
      playerNo: 10,
      minutes: 2,
      offence: "Hakning",
      synced: true,
    },
    penalty: {
      id: "pen_ev_pen_away",
      eventId: "ev_pen_away",
      team: "away",
      playerNo: 10,
      minutes: 2,
      offence: "Hakning",
      remainingSec: 120,
      countsShorthanded: true,
    },
  },
];

const GOLDEN_PROTOCOL = {
  phase: "match",
  period: "P1",
  clockSec: 1197,
  homeGoals: 1,
  awayGoals: 0,
  homeShots: 1,
  awayShots: 0,
  activePenalty: "Bortalaget #10 Hakning 120",
  eventIds: ["ev_pen_away", "ev_goal_home", "ev_start"],
};

describe("golden-test enligt D5", () => {
  it("ger samma protokoll när samma åtgärdssekvens spelas upp två gånger", () => {
    const first = replayActions(makeInitialState(), GOLDEN_ACTIONS);
    const second = replayActions(makeInitialState(), GOLDEN_ACTIONS);
    const stats = computeMatchStats(first.events, "sekretariat", 3, null);
    const protocol = {
      phase: first.phase,
      period: first.period,
      clockSec: first.clockSec,
      homeGoals: stats.homeGoals,
      awayGoals: stats.awayGoals,
      homeShots: stats.homeShots,
      awayShots: stats.awayShots,
      activePenalty:
        first.activePenalties[0] == null
          ? ""
          : "Bortalaget #" +
            first.activePenalties[0].playerNo +
            " " +
            first.activePenalties[0].offence +
            " " +
            first.activePenalties[0].remainingSec,
      eventIds: first.events.map((event) => event.id),
    };
    expect(protocol).toEqual(GOLDEN_PROTOCOL);
    expect(second).toEqual(first);
  });
});
