import { describe, expect, it } from "vitest";
import {
  adjustPenaltiesForClockDelta,
  canControlClock,
  clockAfterOtLenChange,
  clockAfterPeriodChange,
  clockAfterPeriodLenChange,
  computeGameSituation,
  computeMatchStats,
  deriveClockRunningFromLog,
  countsShorthanded,
  displayedClockSec,
  elapsedTimeStr,
  formatClock,
  goalAttackedSide,
  homeDefendsSide,
  isMatchEndingPeriod,
  parseMmSs,
  periodLengthSec,
  periodOrder,
  remainingFromDisplayed,
  resolvedShotTeam,
  tickActivePenalties,
  tickMatchClock,
  type ActivePenalty,
  type MatchEvent,
} from "./matchLogic";

function penalty(partial: Partial<ActivePenalty> & Pick<ActivePenalty, "team">): ActivePenalty {
  return {
    id: partial.id ?? "pen_1",
    eventId: partial.eventId ?? "ev_1",
    team: partial.team,
    playerNo: partial.playerNo ?? 9,
    minutes: partial.minutes ?? 2,
    offence: partial.offence ?? "Hakning",
    remainingSec: partial.remainingSec ?? 120,
    countsShorthanded: partial.countsShorthanded ?? true,
  };
}

function goal(partial: Partial<MatchEvent> & Pick<MatchEvent, "team" | "period">): MatchEvent {
  return {
    id: partial.id ?? "ev_goal",
    type: "goal",
    team: partial.team,
    period: partial.period,
    timeStr: partial.timeStr ?? "01:00",
    playerNo: partial.playerNo ?? 11,
    synced: partial.synced ?? true,
    side: partial.side,
  };
}

describe("klockbehörighet", () => {
  it("låter bara tidtagare och OVR styra klockan", () => {
    expect(canControlClock("tidtagare")).toBe(true);
    expect(canControlClock("ovr")).toBe(true);
    expect(canControlClock("speaker")).toBe(false);
    expect(canControlClock("boxSekretariat")).toBe(false);
    expect(canControlClock("boxBortre")).toBe(false);
    expect(canControlClock(null)).toBe(false);
    expect(canControlClock(undefined)).toBe(false);
  });
});

describe("periodlogik", () => {
  it("byter sida varje period och låter OT räknas som ny period", () => {
    expect(periodOrder(3)).toEqual(["P1", "P2", "P3", "OT"]);
    expect(periodOrder(2)).toEqual(["P1", "P2", "OT"]);
    expect(homeDefendsSide("P1", "sekretariat", 3)).toBe("sekretariat");
    expect(homeDefendsSide("P2", "sekretariat", 3)).toBe("bortre");
    expect(homeDefendsSide("P3", "sekretariat", 3)).toBe("sekretariat");
    expect(homeDefendsSide("OT", "sekretariat", 3)).toBe("bortre");
    expect(homeDefendsSide("OT", "sekretariat", 3, "sekretariat")).toBe("sekretariat");
    expect(homeDefendsSide("OT", "sekretariat", 2)).toBe("sekretariat");
  });

  it("använder periodlängd och OT-längd utan muterade globaler", () => {
    expect(periodLengthSec("P1")).toBe(20 * 60);
    expect(periodLengthSec("OT")).toBe(5 * 60);
    expect(periodLengthSec("P2", { periodLen: 15 * 60, otLen: 10 * 60 })).toBe(15 * 60);
    expect(periodLengthSec("OT", { periodLen: 15 * 60, otLen: 10 * 60 })).toBe(10 * 60);
    expect(clockAfterPeriodChange("P3")).toBe(20 * 60);
    expect(clockAfterPeriodChange("OT", { periodLen: 20 * 60, otLen: 8 * 60 })).toBe(8 * 60);
  });

  it("räknar speltid upp från 00:00 och kan visa klockan upp eller ner", () => {
    expect(formatClock(90)).toBe("01:30");
    expect(parseMmSs("12:30")).toBe(12 * 60 + 30);
    expect(parseMmSs("12:60")).toBeNull();
    expect(elapsedTimeStr("P1", 20 * 60)).toBe("00:00");
    expect(elapsedTimeStr("P1", 19 * 60)).toBe("01:00");
    expect(elapsedTimeStr("OT", 4 * 60)).toBe("01:00");
    expect(displayedClockSec(19 * 60, "P1", "down")).toBe(19 * 60);
    expect(displayedClockSec(19 * 60, "P1", "up")).toBe(60);
    expect(remainingFromDisplayed(60, "P1", "up")).toBe(19 * 60);
  });

  it("justerar klockan när periodlängden ändras", () => {
    expect(clockAfterPeriodLenChange("P1", 20 * 60, 20 * 60, 15 * 60)).toBe(15 * 60);
    expect(clockAfterPeriodLenChange("P1", 10 * 60, 20 * 60, 15 * 60)).toBe(10 * 60);
    expect(clockAfterPeriodLenChange("P1", 18 * 60, 20 * 60, 15 * 60)).toBe(15 * 60);
    expect(clockAfterPeriodLenChange("OT", 5 * 60, 20 * 60, 15 * 60)).toBe(5 * 60);
    expect(clockAfterOtLenChange("OT", 5 * 60, 5 * 60, 10 * 60)).toBe(10 * 60);
    expect(clockAfterOtLenChange("P2", 12 * 60, 5 * 60, 10 * 60)).toBe(12 * 60);
  });

  it("markerar sista ordinarie period och OT som matchslut", () => {
    expect(isMatchEndingPeriod("P3", 3)).toBe(true);
    expect(isMatchEndingPeriod("P2", 2)).toBe(true);
    expect(isMatchEndingPeriod("P2", 3)).toBe(false);
    expect(isMatchEndingPeriod("OT", 3)).toBe(true);
  });
});

describe("mål", () => {
  it("föreslår EQ, PP och SH utifrån pågående utvisningar", () => {
    expect(computeGameSituation("home", [])).toBe("EQ");
    expect(computeGameSituation("home", [penalty({ team: "away" })])).toBe("PP1");
    expect(
      computeGameSituation("home", [penalty({ team: "away", id: "a" }), penalty({ team: "away", id: "b" })])
    ).toBe("PP2");
    expect(computeGameSituation("home", [penalty({ team: "home" })])).toBe("SH1");
    expect(
      computeGameSituation("home", [penalty({ team: "home", id: "a" }), penalty({ team: "home", id: "b" })])
    ).toBe("SH2");
    expect(computeGameSituation("away", [penalty({ team: "home" })])).toBe("PP1");
  });

  it("räknar högst två utvisningar per lag och ignorerar 10- och 20-minutare", () => {
    const three = [
      penalty({ team: "away", id: "a" }),
      penalty({ team: "away", id: "b" }),
      penalty({ team: "away", id: "c" }),
    ];
    expect(computeGameSituation("home", three)).toBe("PP2");
    expect(
      computeGameSituation("home", [penalty({ team: "away", minutes: 10, countsShorthanded: false })])
    ).toBe("EQ");
  });

  it("lägger målet på den sida som det målgörande laget anfaller", () => {
    expect(goalAttackedSide("home", "P1", "sekretariat", 3)).toBe("bortre");
    expect(goalAttackedSide("away", "P1", "sekretariat", 3)).toBe("sekretariat");
    expect(goalAttackedSide("home", "P2", "sekretariat", 3)).toBe("sekretariat");
  });

  it("räknar mål som skott och summerar ställningen", () => {
    const events: MatchEvent[] = [
      goal({ id: "g1", team: "home", period: "P1", side: "bortre" }),
      goal({ id: "g2", team: "away", period: "P2", side: "bortre" }),
      {
        id: "s1",
        type: "shot",
        team: "home",
        period: "P1",
        timeStr: "02:00",
        side: "bortre",
        synced: false,
      },
    ];
    const stats = computeMatchStats(events, "sekretariat", 3, null);
    expect(stats.homeGoals).toBe(1);
    expect(stats.awayGoals).toBe(1);
    expect(stats.homeShots).toBe(2);
    expect(stats.awayShots).toBe(1);
    expect(stats.shotsByPeriod.P1).toEqual({ home: 2, away: 0 });
    expect(stats.shotsByPeriod.P2).toEqual({ home: 0, away: 1 });
    expect(stats.unsyncedCount).toBe(1);
  });

  it("behåller laget som sparades på skottet när sidinställningen ändras", () => {
    const events: MatchEvent[] = [
      {
        id: "s_saved",
        type: "shot",
        team: "away",
        period: "P1",
        timeStr: "02:00",
        side: "bortre",
        synced: true,
      },
    ];
    const before = computeMatchStats(events, "sekretariat", 3, null);
    const afterSideChange = computeMatchStats(events, "bortre", 3, null);
    expect(before.awayShots).toBe(1);
    expect(before.homeShots).toBe(0);
    expect(afterSideChange.awayShots).toBe(1);
    expect(afterSideChange.homeShots).toBe(0);
    expect(resolvedShotTeam(events[0]!, "bortre", 3, null)).toBe("away");
  });
});

function clockEvent(
  id: string,
  clockKind: NonNullable<MatchEvent["clockKind"]>,
  extra: Partial<MatchEvent> = {}
): MatchEvent {
  return {
    id,
    type: "clock",
    team: "home",
    period: "P1",
    timeStr: "00:00",
    clockKind,
    fromSec: 1200,
    toSec: 1200,
    synced: true,
    ...extra,
  };
}

describe("klockans gångläge från loggen", () => {
  it("räknar tom logg som att klockan stod", () => {
    expect(deriveClockRunningFromLog([])).toBe(false);
  });

  it("räknar loggen som gående när den slutar med start", () => {
    expect(deriveClockRunningFromLog([clockEvent("start", "start")])).toBe(true);
    expect(
      deriveClockRunningFromLog([clockEvent("tick", "tick"), clockEvent("start", "start")])
    ).toBe(true);
  });

  it("räknar loggen som stoppad när den slutar med stopp", () => {
    expect(
      deriveClockRunningFromLog([clockEvent("stop", "stop"), clockEvent("start", "start")])
    ).toBe(false);
  });

  it("bortser från en korrigerad start och ett korrigerat stopp", () => {
    const correctedStart = [
      clockEvent("correct_start", "correct", { correctsEventId: "start" }),
      clockEvent("start", "start"),
    ];
    expect(deriveClockRunningFromLog(correctedStart)).toBe(false);

    const correctedStop = [
      clockEvent("correct_stop", "correct", { correctsEventId: "stop" }),
      clockEvent("stop", "stop"),
      clockEvent("start", "start"),
    ];
    expect(deriveClockRunningFromLog(correctedStop)).toBe(true);
  });

  it("låter signalförlust och återställd signal inte ändra gångläget", () => {
    const stoppedAfterSignal = [
      clockEvent("stop", "stop"),
      clockEvent("restored", "signal_restored"),
      clockEvent("lost", "signal_lost"),
      clockEvent("start", "start"),
    ];
    expect(deriveClockRunningFromLog(stoppedAfterSignal)).toBe(false);

    const runningAfterSignal = [
      clockEvent("restored", "signal_restored"),
      clockEvent("lost", "signal_lost"),
      clockEvent("start", "start"),
    ];
    expect(deriveClockRunningFromLog(runningAfterSignal)).toBe(true);
  });

  it("räknar start i period 2 som gående tills periodens stopp", () => {
    const startedInP2 = [
      clockEvent("start_p2", "start", { period: "P2", timeStr: "00:00" }),
      clockEvent("stop_p1", "stop", { period: "P1", timeStr: "20:00" }),
      clockEvent("start_p1", "start", { period: "P1", timeStr: "00:00" }),
    ];
    expect(deriveClockRunningFromLog(startedInP2)).toBe(true);

    const stoppedInP2 = [clockEvent("stop_p2", "stop", { period: "P2", timeStr: "04:00" }), ...startedInP2];
    expect(deriveClockRunningFromLog(stoppedInP2)).toBe(false);
  });
});

describe("utvisningar", () => {
  it("låter 2 och 5 minuter ge spel i numerärt underläge", () => {
    expect(countsShorthanded(2)).toBe(true);
    expect(countsShorthanded(5)).toBe(true);
    expect(countsShorthanded(10)).toBe(false);
    expect(countsShorthanded(20)).toBe(false);
  });

  it("räknar ner alla aktiva utvisningar parallellt och tar bort dem vid noll", () => {
    const start = [
      penalty({ id: "a", team: "home", remainingSec: 2 }),
      penalty({ id: "b", team: "away", remainingSec: 1 }),
    ];
    const afterOne = tickActivePenalties(start);
    expect(afterOne.map((p) => p.id)).toEqual(["a"]);
    expect(afterOne[0]?.remainingSec).toBe(1);
    const afterTwo = tickActivePenalties(afterOne);
    expect(afterTwo).toEqual([]);
  });

  it("stoppar både klocka och utvisningar när perioden redan är slut", () => {
    const pens = [penalty({ team: "home", remainingSec: 40 })];
    expect(tickMatchClock(0, pens)).toEqual({ clockSec: 0, activePenalties: pens });
    const ticked = tickMatchClock(10, pens);
    expect(ticked.clockSec).toBe(9);
    expect(ticked.activePenalties[0]?.remainingSec).toBe(39);
  });

  it("låter utvisningarna följa med när matchklockan justeras", () => {
    const pens = [penalty({ team: "home", remainingSec: 80, minutes: 2 })];
    expect(adjustPenaltiesForClockDelta(pens, 10)[0]?.remainingSec).toBe(70);
    expect(adjustPenaltiesForClockDelta(pens, -30)[0]?.remainingSec).toBe(110);
    expect(adjustPenaltiesForClockDelta(pens, -50)[0]?.remainingSec).toBe(120);
    expect(adjustPenaltiesForClockDelta(pens, 80)).toEqual([]);
  });

  it("väcker inte en utvisning som redan gått ut när klockan justeras bakåt", () => {
    const expired = adjustPenaltiesForClockDelta([penalty({ team: "home", remainingSec: 5, minutes: 2 })], 5);
    expect(expired).toEqual([]);
    expect(adjustPenaltiesForClockDelta(expired, -30)).toEqual([]);
  });
});
