import { describe, expect, it } from "vitest";
import { makeInitialState } from "./demoData";
import { computeMatchStats, type MatchEvent } from "./matchLogic";
import { matchReducer, replayActions, type MatchAction } from "./reducer";
import { SCHEMA_VERSION } from "./schema";

function goalEvent(id: string): MatchEvent {
  return {
    id,
    type: "goal",
    team: "home",
    period: "P1",
    timeStr: "00:10",
    playerNo: 11,
    assist1: null,
    assist2: null,
    gs: "EQ",
    eng: false,
    plusLine: 1,
    minusLine: 1,
    side: "bortre",
    synced: true,
  };
}

describe("matchReducer", () => {
  it("startar matchen i period 1 med full periodtid", () => {
    const start = makeInitialState();
    const next = matchReducer(start, {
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
    });
    expect(next.phase).toBe("match");
    expect(next.period).toBe("P1");
    expect(next.clockSec).toBe(20 * 60);
    expect(next.events[0]?.note).toBe("Match startad");
    expect(next.schemaversion).toBe(SCHEMA_VERSION);
  });

  it("räknar ner klocka och utvisning med samma tick", () => {
    let state = makeInitialState();
    state = matchReducer(state, {
      type: "confirm_penalty",
      lastSyncText: "Synkad (demo) kl. 12:00",
      event: {
        id: "ev_pen",
        type: "penalty",
        team: "away",
        period: "P1",
        timeStr: "00:05",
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
    });
    state = matchReducer(state, { type: "clock_tick" });
    expect(state.clockSec).toBe(20 * 60 - 1);
    expect(state.activePenalties[0]?.remainingSec).toBe(119);
  });

  it("avvisar en ogiltig händelse i stället för att spara den", () => {
    const start = makeInitialState();
    const invalid = {
      ...goalEvent("ev_bad"),
      timeStr: "",
    };
    const next = matchReducer(start, {
      type: "confirm_goal",
      event: invalid,
      lastSyncText: "ska inte sparas",
    });
    expect(next).toBe(start);
    expect(next.events).toHaveLength(0);
    expect(next.lastSyncText).toBe(start.lastSyncText);
  });

  it("märker händelser med klocka: manuell när signalen saknas", () => {
    let state = makeInitialState();
    state = matchReducer(state, { type: "set_clock_input", clockInput: "manual" });
    state = matchReducer(state, {
      type: "confirm_goal",
      lastSyncText: "ok",
      event: goalEvent("ev_goal"),
    });
    expect(state.events[0]?.clockSource).toBe("manuell");
  });

  it("räknar fram klockan med förfluten tid i stället för ett tick i taget", () => {
    let state = makeInitialState();
    state = matchReducer(state, { type: "clock_elapsed", elapsedSec: 4 });
    expect(state.clockSec).toBe(20 * 60 - 4);
  });

  it("rättar en klockjustering genom att lägga till en korrigering och flytta tillbaka klockan", () => {
    let state = matchReducer(makeInitialState(), { type: "choose_role", role: "tidtagare" });
    state = matchReducer(state, {
      type: "commit_clock",
      toSec: 1100,
      event: {
        id: "ev_adjust",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "01:40",
        fromSec: 1200,
        toSec: 1100,
        clockKind: "adjust",
        penSnapshot: [],
        actorRole: "tidtagare",
        synced: true,
      },
    });
    expect(state.clockSec).toBe(1100);
    state = matchReducer(state, {
      type: "undo_last",
      correction: {
        id: "ev_correct",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "00:00",
        fromSec: 1100,
        toSec: 1200,
        clockKind: "correct",
        actorRole: "tidtagare",
        recordedAt: "2026-12-22T14:00:00.000Z",
        synced: true,
      },
    });
    expect(state.clockSec).toBe(1200);
    expect(state.events.map((event) => event.id)).toEqual(["ev_correct", "ev_adjust"]);
    expect(state.events[0]?.correctsEventId).toBe("ev_adjust");
    expect(state.events[1]?.clockKind).toBe("adjust");
  });

  it("raderar inte en klockhändelse när den tas bort från loggen", () => {
    let state = matchReducer(makeInitialState(), { type: "choose_role", role: "tidtagare" });
    state = matchReducer(state, {
      type: "append_event",
      event: {
        id: "ev_start_clock",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "00:00",
        fromSec: 1200,
        toSec: 1200,
        clockKind: "start",
        actorRole: "tidtagare",
        synced: true,
      },
    });
    const withoutCorrection = matchReducer(state, { type: "delete_event", id: "ev_start_clock" });
    expect(withoutCorrection.events).toHaveLength(1);
    state = matchReducer(state, {
      type: "delete_event",
      id: "ev_start_clock",
      correction: {
        id: "ev_correct_start",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "00:00",
        fromSec: 1200,
        toSec: 1200,
        clockKind: "correct",
        actorRole: "tidtagare",
        recordedAt: "2026-12-22T14:00:00.000Z",
        synced: true,
      },
    });
    expect(state.events.map((event) => event.id)).toEqual(["ev_correct_start", "ev_start_clock"]);
    expect(state.clockSec).toBe(1200);
  });

  it("gör inte dubbla klockkorrigeringar och låter inte upprepad ångra slå fram och tillbaka", () => {
    let state = matchReducer(makeInitialState(), { type: "choose_role", role: "tidtagare" });
    state = matchReducer(state, {
      type: "commit_clock",
      toSec: 1100,
      event: {
        id: "ev_adjust",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "01:40",
        fromSec: 1200,
        toSec: 1100,
        clockKind: "adjust",
        penSnapshot: [],
        actorRole: "tidtagare",
        synced: true,
      },
    });
    const correction = {
      id: "ev_correct",
      type: "clock" as const,
      team: "home" as const,
      period: "P1" as const,
      timeStr: "00:00",
      fromSec: 1100,
      toSec: 1200,
      clockKind: "correct" as const,
      actorRole: "tidtagare" as const,
      recordedAt: "2026-12-22T14:00:00.000Z",
      synced: true,
    };
    state = matchReducer(state, { type: "undo_last", correction });
    const afterUndo = state;
    state = matchReducer(state, { type: "undo_last", correction: { ...correction, id: "ev_correct_again" } });
    expect(state).toBe(afterUndo);
    expect(state.clockSec).toBe(1200);
    state = matchReducer(state, {
      type: "delete_event",
      id: "ev_adjust",
      correction: { ...correction, id: "ev_correct_delete" },
    });
    expect(state.events.filter((event) => event.clockKind === "correct")).toHaveLength(1);
    state = matchReducer(state, {
      type: "correct_clock",
      targetId: "ev_adjust",
      event: { ...correction, id: "ev_correct_again_2" },
    });
    expect(state.events.filter((event) => event.clockKind === "correct")).toHaveLength(1);
    expect(state.clockSec).toBe(1200);
  });

  it("avvisar en klockkorrigering när ingen roll är vald", () => {
    let state = matchReducer(makeInitialState(), { type: "choose_role", role: "tidtagare" });
    state = matchReducer(state, {
      type: "commit_clock",
      toSec: 1100,
      event: {
        id: "ev_adjust",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "01:40",
        fromSec: 1200,
        toSec: 1100,
        clockKind: "adjust",
        penSnapshot: [],
        actorRole: "tidtagare",
        synced: true,
      },
    });
    state = { ...state, role: null };
    const before = state;
    const next = matchReducer(state, {
      type: "undo_last",
      correction: {
        id: "ev_correct",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "00:00",
        fromSec: 1100,
        toSec: 1200,
        clockKind: "correct",
        recordedAt: "2026-12-22T14:00:00.000Z",
        synced: true,
      },
    });
    expect(next).toBe(before);
    expect(next.clockSec).toBe(1100);
    expect(next.events.map((event) => event.id)).toEqual(["ev_adjust"]);
  });

  it("avvisar en klockkorrigering från en roll som inte får styra klockan", () => {
    let state = matchReducer(makeInitialState(), { type: "choose_role", role: "tidtagare" });
    state = matchReducer(state, {
      type: "commit_clock",
      toSec: 1100,
      event: {
        id: "ev_adjust",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "01:40",
        fromSec: 1200,
        toSec: 1100,
        clockKind: "adjust",
        penSnapshot: [],
        actorRole: "tidtagare",
        synced: true,
      },
    });
    state = matchReducer(state, { type: "choose_role", role: "speaker" });
    const before = state;
    const next = matchReducer(state, {
      type: "delete_event",
      id: "ev_adjust",
      correction: {
        id: "ev_correct",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "00:00",
        fromSec: 1100,
        toSec: 1200,
        clockKind: "correct",
        actorRole: "speaker",
        recordedAt: "2026-12-22T14:00:00.000Z",
        synced: true,
      },
    });
    expect(next).toBe(before);
    expect(next.clockSec).toBe(1100);
    expect(next.events.map((event) => event.id)).toEqual(["ev_adjust"]);
  });

  it("avvisar en klockkorrigering utan correctsEventId, actorRole eller recordedAt", () => {
    const start = makeInitialState();
    const next = matchReducer(start, {
      type: "append_event",
      event: {
        id: "ev_bad_correct",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "00:00",
        fromSec: 1200,
        toSec: 1200,
        clockKind: "correct",
        synced: true,
      },
    });
    expect(next.events).toHaveLength(0);
  });

  it("lägger till mål och återställer perioden vid periodbyte", () => {
    let state = makeInitialState();
    state = matchReducer(state, {
      type: "confirm_goal",
      event: goalEvent("ev_goal"),
      lastSyncText: "Synkad (demo) kl. 12:00",
    });
    const stats = computeMatchStats(state.events, "sekretariat", 3, null);
    expect(stats.homeGoals).toBe(1);
    expect(stats.homeShots).toBe(1);
    state = matchReducer(state, { type: "choose_role", role: "ovr" });
    state = matchReducer(state, { type: "change_period", period: "P2" });
    expect(state.period).toBe("P2");
    expect(state.clockSec).toBe(20 * 60);
    expect(state.events).toHaveLength(1);
  });

  it("ångrar senaste målet och tar bort tillhörande utvisning", () => {
    let state = makeInitialState();
    state = matchReducer(state, {
      type: "confirm_penalty",
      lastSyncText: "kö",
      event: {
        id: "ev_pen",
        type: "penalty",
        team: "home",
        period: "P1",
        timeStr: "01:00",
        playerNo: 4,
        minutes: 2,
        offence: "Tripping",
        synced: true,
      },
      penalty: {
        id: "pen_ev_pen",
        eventId: "ev_pen",
        team: "home",
        playerNo: 4,
        minutes: 2,
        offence: "Tripping",
        remainingSec: 120,
        countsShorthanded: true,
      },
    });
    state = matchReducer(state, { type: "undo_last" });
    expect(state.events).toHaveLength(0);
    expect(state.activePenalties).toHaveLength(0);
  });

  it("spelar upp samma åtgärdssekvens till samma läge", () => {
    const actions: MatchAction[] = [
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
      { type: "confirm_goal", event: goalEvent("ev_goal"), lastSyncText: "ok" },
    ];
    const once = replayActions(makeInitialState(), actions);
    const twice = replayActions(makeInitialState(), actions);
    expect(once).toEqual(twice);
    expect(once.clockSec).toBe(20 * 60 - 2);
    expect(computeMatchStats(once.events, "sekretariat", 3, null).homeGoals).toBe(1);
  });

  it("läser ett äldre sparat läge via hydrate", () => {
    const hydrated = matchReducer(makeInitialState(), {
      type: "hydrate",
      raw: {
        period: "P1",
        clockSec: 1190,
        events: [
          {
            id: "ev_legacy_goal",
            type: "goal",
            team: "away",
            period: "P1",
            time: "00:10",
            player: 18,
            synced: true,
          },
        ],
        activePenalties: [],
        homeLineup: makeInitialState().homeLineup,
        awayLineup: makeInitialState().awayLineup,
        homeLocked: true,
        awayLocked: true,
        homeGoalie: 1,
        awayGoalie: 35,
        offlineSim: false,
        lastSyncText: "Ej skickad ännu (demo)",
      },
    });
    expect(hydrated.clockSec).toBe(1190);
    expect(hydrated.events[0]?.playerNo).toBe(18);
    expect(hydrated.events[0]?.schemaversion).toBe(SCHEMA_VERSION);
  });

  it("låter speakern kvittera en händelse som uppläst", () => {
    let state = matchReducer(makeInitialState(), {
      type: "confirm_goal",
      event: goalEvent("ev_goal"),
      lastSyncText: "ok",
    });
    state = matchReducer(state, { type: "ack_speaker", eventId: "ev_goal" });
    expect(state.speakerAckedIds).toEqual(["ev_goal"]);
    state = matchReducer(state, { type: "ack_speaker", eventId: "ev_goal" });
    expect(state.speakerAckedIds).toEqual(["ev_goal"]);
    state = matchReducer(state, { type: "undo_last" });
    expect(state.events).toHaveLength(0);
    expect(state.speakerAckedIds).toEqual([]);
  });

  it("låter tidtagare och OVR skriva klockhändelser, justera, byta period och ändra klockläge", () => {
    for (const role of ["tidtagare", "ovr"] as const) {
      let state = matchReducer(makeInitialState(), { type: "choose_role", role });
      state = matchReducer(state, {
        type: "append_event",
        event: {
          id: "ev_start_" + role,
          type: "clock",
          team: "home",
          period: "P1",
          timeStr: "00:00",
          fromSec: 1200,
          toSec: 1200,
          clockKind: "start",
          actorRole: role,
          synced: true,
        },
      });
      expect(state.events[0]?.id).toBe("ev_start_" + role);
      state = matchReducer(state, {
        type: "commit_clock",
        toSec: 1100,
        event: {
          id: "ev_clock_" + role,
          type: "clock",
          team: "home",
          period: "P1",
          timeStr: "01:40",
          fromSec: 1200,
          toSec: 1100,
          actorRole: role,
          synced: true,
        },
      });
      expect(state.clockSec).toBe(1100);
      state = matchReducer(state, { type: "change_period", period: "P2" });
      expect(state.period).toBe("P2");
      state = matchReducer(state, { type: "set_clock_mode", mode: "up" });
      expect(state.clockMode).toBe("up");
    }
  });

  it("avvisar klockhändelser, korrigeringar och klockläge från speaker och bås", () => {
    for (const role of ["speaker", "boxSekretariat", "boxBortre"] as const) {
      let state = matchReducer(makeInitialState(), { type: "choose_role", role });
      const before = state;
      state = matchReducer(state, {
        type: "append_event",
        event: {
          id: "ev_start_denied",
          type: "clock",
          team: "home",
          period: "P1",
          timeStr: "00:00",
          clockKind: "start",
          actorRole: role,
          synced: true,
        },
      });
      state = matchReducer(state, {
        type: "commit_clock",
        toSec: 1000,
        event: {
          id: "ev_clock_denied",
          type: "clock",
          team: "home",
          period: "P1",
          timeStr: "03:20",
          fromSec: 1200,
          toSec: 1000,
          actorRole: role,
          synced: true,
        },
      });
      state = matchReducer(state, { type: "change_period", period: "P2" });
      state = matchReducer(state, { type: "set_clock_mode", mode: "up" });
      expect(state.clockSec).toBe(before.clockSec);
      expect(state.period).toBe("P1");
      expect(state.clockMode).toBe("down");
      expect(state.events).toEqual(before.events);
    }
  });

  it("avvisar en klockhändelse när actorRole inte är den valda rollen", () => {
    let state = matchReducer(makeInitialState(), { type: "choose_role", role: "tidtagare" });
    const before = state;
    state = matchReducer(state, {
      type: "append_event",
      event: {
        id: "ev_wrong_actor",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "00:00",
        clockKind: "start",
        actorRole: "ovr",
        synced: true,
      },
    });
    expect(state).toBe(before);
  });

  it("loggar ett återställningsstopp för tidtagare och avvisar det från speaker", () => {
    let state = matchReducer(makeInitialState(), { type: "choose_role", role: "tidtagare" });
    state = matchReducer(state, {
      type: "append_event",
      event: {
        id: "ev_recovery_stop",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "01:00",
        fromSec: 1140,
        toSec: 1140,
        clockKind: "stop",
        reason: "recovery",
        actorRole: "tidtagare",
        synced: true,
      },
    });
    expect(state.events[0]?.reason).toBe("recovery");
    expect(state.events[0]?.actorRole).toBe("tidtagare");

    state = matchReducer(state, { type: "choose_role", role: "speaker" });
    const before = state;
    state = matchReducer(state, {
      type: "append_event",
      event: {
        id: "ev_recovery_denied",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "01:00",
        fromSec: 1140,
        toSec: 1140,
        clockKind: "stop",
        reason: "recovery",
        actorRole: "speaker",
        synced: true,
      },
    });
    expect(state).toBe(before);
  });
});
