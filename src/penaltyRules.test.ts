import { describe, expect, it } from "vitest";
import {
  advancePenalties,
  applyPowerPlayGoal,
  computeGameSituation,
  enqueuePenalty,
  onIceStrength,
  releasePenalty,
  tickMatchClock,
  type ActivePenalty,
} from "./matchLogic";
import { DEFAULT_HOCKEY_RULES } from "./rulesConfig";
import { makeInitialState } from "./demoData";
import { matchReducer } from "./reducer";

function penalty(partial: Partial<ActivePenalty> & Pick<ActivePenalty, "id" | "team">): ActivePenalty {
  return {
    eventId: partial.eventId ?? partial.id,
    playerNo: partial.playerNo ?? 9,
    minutes: partial.minutes ?? 2,
    offence: partial.offence ?? "Hakning",
    remainingSec: partial.remainingSec ?? (partial.minutes ?? 2) * 60,
    countsShorthanded: partial.countsShorthanded ?? true,
    serving: partial.serving,
    assessedSeq: partial.assessedSeq,
    ...partial,
  };
}

describe("utvisningskö", () => {
  it("låter högst två utvisningar per lag gå samtidigt och köar den tredje", () => {
    let pens: ActivePenalty[] = [];
    pens = enqueuePenalty(pens, penalty({ id: "a", team: "home", assessedSeq: 1 }));
    pens = enqueuePenalty(pens, penalty({ id: "b", team: "home", assessedSeq: 2 }));
    pens = enqueuePenalty(pens, penalty({ id: "c", team: "home", assessedSeq: 3 }));
    expect(pens.map((p) => ({ id: p.id, serving: p.serving }))).toEqual([
      { id: "a", serving: true },
      { id: "b", serving: true },
      { id: "c", serving: false },
    ]);
    expect(onIceStrength("P1", pens)).toEqual({ home: 3, away: 5 });
  });

  it("startar kön först när en pågående utvisning tar slut", () => {
    let pens: ActivePenalty[] = [];
    pens = enqueuePenalty(pens, penalty({ id: "a", team: "away", remainingSec: 2, assessedSeq: 1 }));
    pens = enqueuePenalty(pens, penalty({ id: "b", team: "away", remainingSec: 40, assessedSeq: 2 }));
    pens = enqueuePenalty(pens, penalty({ id: "c", team: "away", remainingSec: 120, assessedSeq: 3 }));
    const afterOne = advancePenalties(pens, 1);
    expect(afterOne.find((p) => p.id === "c")?.serving).toBe(false);
    expect(afterOne.find((p) => p.id === "c")?.remainingSec).toBe(120);
    const afterTwo = advancePenalties(afterOne, 1);
    const queued = afterTwo.find((p) => p.id === "c");
    expect(afterTwo.find((p) => p.id === "a")).toBeUndefined();
    expect(queued?.serving).toBe(true);
    expect(queued?.remainingSec).toBe(120);
    const afterThree = advancePenalties(afterTwo, 1);
    expect(afterThree.find((p) => p.id === "c")?.remainingSec).toBe(119);
  });

  it("räknar inte 10 minuter som numerär och köar därför inte bakom två tvåminutare plus en tio", () => {
    let pens: ActivePenalty[] = [];
    pens = enqueuePenalty(pens, penalty({ id: "a", team: "home", minutes: 2 }));
    pens = enqueuePenalty(pens, penalty({ id: "b", team: "home", minutes: 2 }));
    pens = enqueuePenalty(
      pens,
      penalty({ id: "m", team: "home", minutes: 10, countsShorthanded: false, remainingSec: 600 })
    );
    expect(pens.find((p) => p.id === "m")?.serving).toBe(true);
    expect(servingIds(pens)).toEqual(["a", "b", "m"]);
  });

  it("startar nästa i kön om en pågående utvisning avslutas manuellt", () => {
    let pens: ActivePenalty[] = [];
    pens = enqueuePenalty(pens, penalty({ id: "a", team: "home" }));
    pens = enqueuePenalty(pens, penalty({ id: "b", team: "home" }));
    pens = enqueuePenalty(pens, penalty({ id: "c", team: "home" }));
    const next = releasePenalty(pens, "a");
    expect(next.find((p) => p.id === "c")?.serving).toBe(true);
  });
});

describe("powerplaymål", () => {
  it("avslutar den mindre utvisning som har minst tid kvar", () => {
    const pens = [
      penalty({ id: "long", team: "away", remainingSec: 90, assessedSeq: 1, serving: true }),
      penalty({ id: "short", team: "away", remainingSec: 25, assessedSeq: 2, serving: true }),
    ];
    const next = applyPowerPlayGoal(pens, "home", "P1");
    expect(next.map((p) => p.id)).toEqual(["long"]);
  });

  it("låter lagkaptenens lika-tid-fall avgöras av först påbörjad utvisning", () => {
    const pens = [
      penalty({ id: "first", team: "away", remainingSec: 40, assessedSeq: 1, serving: true }),
      penalty({ id: "second", team: "away", remainingSec: 40, assessedSeq: 2, serving: true }),
    ];
    expect(applyPowerPlayGoal(pens, "home", "P1").map((p) => p.id)).toEqual(["second"]);
  });

  it("avslutar inte ett större straff och inte en utvisning vid kvitterat spel", () => {
    const major = [penalty({ id: "maj", team: "away", minutes: 5, remainingSec: 200, serving: true })];
    expect(applyPowerPlayGoal(major, "home", "P1").map((p) => p.id)).toEqual(["maj"]);
    const even = [
      penalty({ id: "h", team: "home", remainingSec: 50, serving: true }),
      penalty({ id: "a", team: "away", remainingSec: 40, serving: true }),
    ];
    expect(applyPowerPlayGoal(even, "home", "P1").map((p) => p.id)).toEqual(["h", "a"]);
  });

  it("startar en köad utvisning när powerplaymålet öppnar en plats", () => {
    let pens: ActivePenalty[] = [];
    pens = enqueuePenalty(pens, penalty({ id: "a", team: "away", remainingSec: 80, assessedSeq: 1 }));
    pens = enqueuePenalty(pens, penalty({ id: "b", team: "away", remainingSec: 30, assessedSeq: 2 }));
    pens = enqueuePenalty(pens, penalty({ id: "c", team: "away", remainingSec: 120, assessedSeq: 3 }));
    const next = applyPowerPlayGoal(pens, "home", "P1");
    expect(next.find((p) => p.id === "b")).toBeUndefined();
    expect(next.find((p) => p.id === "c")?.serving).toBe(true);
    expect(onIceStrength("P1", next)).toEqual({ home: 5, away: 3 });
  });

  it("låter reducern avsluta utvisningen och återställa den vid ångra", () => {
    let state = makeInitialState();
    state = matchReducer(state, {
      type: "confirm_penalty",
      lastSyncText: "ok",
      event: {
        id: "ev_pen",
        type: "penalty",
        team: "away",
        period: "P1",
        timeStr: "01:00",
        playerNo: 10,
        minutes: 2,
        offence: "Hakning",
        synced: true,
      },
      penalty: penalty({ id: "pen_ev_pen", eventId: "ev_pen", team: "away", remainingSec: 80 }),
    });
    state = matchReducer(state, {
      type: "confirm_goal",
      lastSyncText: "ok",
      event: {
        id: "ev_goal",
        type: "goal",
        team: "home",
        period: "P1",
        timeStr: "01:20",
        playerNo: 11,
        gs: "PP1",
        synced: true,
      },
    });
    expect(state.activePenalties).toHaveLength(0);
    state = matchReducer(state, { type: "undo_last" });
    expect(state.activePenalties).toHaveLength(1);
    expect(state.activePenalties[0]?.remainingSec).toBe(80);
  });
});

describe("övertid 3 mot 3 och 4 mot 4", () => {
  it("spelar 3 mot 3 i övertid som standard och 4 mot 3 vid en utvisning", () => {
    expect(onIceStrength("OT", [])).toEqual({ home: 3, away: 3 });
    const one = [penalty({ id: "a", team: "away", serving: true })];
    expect(onIceStrength("OT", one)).toEqual({ home: 4, away: 3 });
    expect(computeGameSituation("home", one, { period: "OT" })).toBe("PP1");
  });

  it("kan ställas om till 4 mot 4", () => {
    const rules = { ...DEFAULT_HOCKEY_RULES, otSkaters: 4 as const };
    expect(onIceStrength("OT", [], rules)).toEqual({ home: 4, away: 4 });
    const one = [penalty({ id: "a", team: "home", serving: true })];
    expect(onIceStrength("OT", one, rules)).toEqual({ home: 3, away: 4 });
    const two = [
      penalty({ id: "a", team: "home", serving: true }),
      penalty({ id: "b", team: "home", serving: true, playerNo: 8 }),
    ];
    expect(onIceStrength("OT", two, rules)).toEqual({ home: 3, away: 5 });
  });

  it("behåller 5 mot 5 som utgångsläge i ordinarie period", () => {
    expect(onIceStrength("P2", [])).toEqual({ home: 5, away: 5 });
    expect(computeGameSituation("home", [penalty({ id: "a", team: "away", serving: true })])).toBe("PP1");
  });
});

describe("klocktick med kö", () => {
  it("räknar inte ner en köad utvisning när matchklockan går", () => {
    let pens: ActivePenalty[] = [];
    pens = enqueuePenalty(pens, penalty({ id: "a", team: "home", remainingSec: 10 }));
    pens = enqueuePenalty(pens, penalty({ id: "b", team: "home", remainingSec: 20 }));
    pens = enqueuePenalty(pens, penalty({ id: "c", team: "home", remainingSec: 120 }));
    const ticked = tickMatchClock(100, pens);
    expect(ticked.activePenalties.find((p) => p.id === "c")?.remainingSec).toBe(120);
    expect(ticked.activePenalties.find((p) => p.id === "a")?.remainingSec).toBe(9);
  });
});

function servingIds(pens: ActivePenalty[]): string[] {
  return pens.filter((p) => p.serving !== false).map((p) => p.id);
}
