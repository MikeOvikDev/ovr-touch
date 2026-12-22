import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { deriveAnnouncements, serializeQueue } from "./announcements";
import { createMatch } from "./createMatch";
import { findForbiddenHits, loadForbiddenTeamNames } from "./forbiddenNames";
import { projectMatch, shootoutWinner } from "./projection";
import {
  clientMustPurge,
  hubMustPurge,
  hubMustWarnUnsubmitted,
  matchStartMs,
  CLIENT_AFTER_SUBMIT_MS,
  CLIENT_HARD_LIMIT_MS,
  HUB_UNSUBMITTED_MS,
  HUB_WARN_BEFORE_UNSUBMITTED_MS,
} from "./retention";
import { DEFAULT_SERIES_RULES, SERIES_WITHOUT_OVERTIME } from "./seriesRules";
import { ev, readyMeta, resetFixtureSeq } from "./testFixtures";
import { validateEvent, type ValidationContext } from "./validate";
import type { PilotEvent } from "./events";

function ctxFor(log: PilotEvent[], role: ValidationContext["sessionRole"], extra?: Partial<ValidationContext>): ValidationContext {
  const projection = projectMatch(log, DEFAULT_SERIES_RULES, readyMeta());
  return {
    projection,
    sessionRole: role,
    sessionPseudonym: "p-" + role,
    nowMonotonicMs: Date.parse("2026-12-22T18:01:00.000Z"),
    speakerSessionActive: false,
    recoveryPending: false,
    meta: readyMeta(),
    ...extra,
  };
}

function baseReadyLog(): PilotEvent[] {
  resetFixtureSeq();
  return [
    ev({ id: "e-ready", type: "match_ready", actorRole: "ovr", hubSeq: 1 }),
    ev({
      id: "e-start",
      type: "clock",
      clockKind: "start",
      actorRole: "tidtagare",
      hubSeq: 2,
      remainingSec: 1200,
      toSec: 1200,
      period: "P1",
    }),
  ];
}

describe("spec 7.2 tester", () => {
  it("1 samma logg ger samma kö på tre enheter och efter omladdning", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      ev({ id: "e-start", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 1200, period: "P1" }),
      ev({ id: "e-stop", type: "clock", clockKind: "stop", actorRole: "tidtagare", remainingSec: 1100, period: "P1" }),
      ev({
        id: "e50",
        type: "goal",
        actorRole: "ovr",
        team: "home",
        period: "P1",
        timeStr: "01:40",
        playerNo: 9,
      }),
    ];
    const shuffled = [log[2]!, log[0]!, log[3]!, log[1]!];
    const a = serializeQueue(deriveAnnouncements(log, DEFAULT_SERIES_RULES));
    const b = serializeQueue(deriveAnnouncements(log, DEFAULT_SERIES_RULES));
    const c = serializeQueue(deriveAnnouncements(shuffled, DEFAULT_SERIES_RULES));
    const reload = serializeQueue(deriveAnnouncements(log, DEFAULT_SERIES_RULES));
    expect(a).toBe(b);
    expect(a).toBe(c);
    expect(a).toBe(reload);
  });

  it("2 kvittens överlever omladdning", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      ev({
        id: "e-ack",
        type: "speaker_ack",
        actorRole: "speaker",
        announcementKey: "full_strength:P2:away:e31",
      }),
    ];
    const queue = deriveAnnouncements(log, DEFAULT_SERIES_RULES);
    expect(queue.unread.some((item) => item.announcementKey === "full_strength:P2:away:e31")).toBe(false);
  });

  it("3 struken PP-följdtext försvinner och utvisningen återupptas", () => {
    resetFixtureSeq();
    const penalty = ev({
      id: "e31",
      type: "penalty",
      actorRole: "ovr",
      team: "away",
      period: "P1",
      timeStr: "01:00",
      playerNo: 10,
      minutes: 2,
      offenceCode: "HOOKING",
    });
    const goal = ev({
      id: "e50",
      type: "goal",
      actorRole: "ovr",
      team: "home",
      period: "P1",
      timeStr: "01:20",
      playerNo: 9,
    });
    const withGoal = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      penalty,
      goal,
    ];
    const before = deriveAnnouncements(withGoal, DEFAULT_SERIES_RULES);
    expect(before.items.some((item) => item.announcementKey === "full_strength:P1:away:e50")).toBe(true);
    const voided = [
      ...withGoal,
      ev({
        id: "e-void",
        type: "void",
        actorRole: "ovr",
        correctsEventId: "e50",
        reasonCode: "GOAL_DISALLOWED",
        duringRunningClock: false,
      }),
    ];
    const after = deriveAnnouncements(voided, DEFAULT_SERIES_RULES);
    expect(after.items.some((item) => item.announcementKey === "full_strength:P1:away:e50")).toBe(false);
    const projected = projectMatch(voided, DEFAULT_SERIES_RULES, readyMeta());
    expect(projected.penalties.some((p) => p.eventId === "e31")).toBe(true);
  });

  it("4 kvitterad men struken ger rättelsetext", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      ev({
        id: "e31",
        type: "penalty",
        actorRole: "ovr",
        team: "away",
        period: "P1",
        timeStr: "01:00",
        playerNo: 10,
        minutes: 2,
        offenceCode: "HOOKING",
      }),
      ev({
        id: "e50",
        type: "goal",
        actorRole: "ovr",
        team: "home",
        period: "P1",
        timeStr: "01:20",
        playerNo: 9,
      }),
      ev({
        id: "e-ack",
        type: "speaker_ack",
        actorRole: "speaker",
        announcementKey: "full_strength:P1:away:e50",
      }),
      ev({
        id: "e-void",
        type: "void",
        actorRole: "ovr",
        correctsEventId: "e50",
        reasonCode: "GOAL_DISALLOWED",
        duringRunningClock: false,
      }),
    ];
    const queue = deriveAnnouncements(log, DEFAULT_SERIES_RULES);
    expect(queue.items.some((item) => item.text.startsWith("RÄTTELSE:"))).toBe(true);
    expect(queue.items.filter((item) => item.announcementKey.startsWith("full_strength:") && !item.acked)).toHaveLength(0);
  });

  it("5 ett utrop per period även om klockan justeras förbi 01:00 två gånger", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      ev({ id: "e-start", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 70, period: "P3" }),
      ev({ id: "e-tick1", type: "clock", clockKind: "tick", actorRole: "tidtagare", remainingSec: 59, period: "P3" }),
      ev({ id: "e-adj", type: "clock", clockKind: "adjust", actorRole: "tidtagare", remainingSec: 80, fromSec: 59, toSec: 80, period: "P3" }),
      ev({ id: "e-tick2", type: "clock", clockKind: "tick", actorRole: "tidtagare", remainingSec: 50, period: "P3" }),
    ];
    const queue = deriveAnnouncements(log, DEFAULT_SERIES_RULES);
    expect(queue.items.filter((item) => item.announcementKey === "one_minute_left:P3")).toHaveLength(1);
  });

  it("6 announcement_trigger avvisas när clockInput inte är manual", () => {
    const log = baseReadyLog();
    const trigger = ev({
      id: "e-trig",
      type: "announcement_trigger",
      actorRole: "tidtagare",
      kind: "one_minute_left",
    });
    const result = validateEvent(trigger, ctxFor(log, "tidtagare"));
    expect(result.ok).toBe(false);
  });

  it("7 PP-mål ger exakt en pp_goal och void tar bort den; kvittad utvisning ger ingen pp_goal", () => {
    resetFixtureSeq();
    const ppLog = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      ev({
        id: "e31",
        type: "penalty",
        actorRole: "ovr",
        team: "away",
        period: "P1",
        timeStr: "01:00",
        playerNo: 10,
        minutes: 2,
        offenceCode: "TRIPPING",
      }),
      ev({
        id: "e50",
        type: "goal",
        actorRole: "ovr",
        team: "home",
        period: "P1",
        timeStr: "01:20",
        playerNo: 9,
      }),
    ];
    const q1 = deriveAnnouncements(ppLog, DEFAULT_SERIES_RULES);
    expect(q1.items.filter((item) => item.announcementKey === "pp_goal:e50")).toHaveLength(1);
    const voided = [
      ...ppLog,
      ev({
        id: "e-void",
        type: "void",
        actorRole: "ovr",
        correctsEventId: "e50",
        reasonCode: "GOAL_DISALLOWED",
        duringRunningClock: false,
      }),
    ];
    const q2 = deriveAnnouncements(voided, DEFAULT_SERIES_RULES);
    expect(q2.items.some((item) => item.announcementKey === "pp_goal:e50")).toBe(false);

    resetFixtureSeq();
    const offsetting = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      ev({
        id: "e-off-h",
        type: "penalty",
        actorRole: "ovr",
        team: "home",
        period: "P1",
        timeStr: "02:00",
        playerNo: 4,
        minutes: 2,
        offenceCode: "HOOKING",
        offsetting: true,
      }),
      ev({
        id: "e-off-a",
        type: "penalty",
        actorRole: "ovr",
        team: "away",
        period: "P1",
        timeStr: "02:00",
        playerNo: 5,
        minutes: 2,
        offenceCode: "HOOKING",
        offsetting: true,
      }),
      ev({
        id: "e-eq",
        type: "goal",
        actorRole: "ovr",
        team: "home",
        period: "P1",
        timeStr: "02:10",
        playerNo: 9,
      }),
    ];
    const q3 = deriveAnnouncements(offsetting, DEFAULT_SERIES_RULES);
    expect(q3.items.some((item) => item.announcementKey.startsWith("pp_goal:"))).toBe(false);
  });

  it("8a P3 2-2 med förlängning ger av perioden", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "g1", type: "goal", actorRole: "ovr", team: "home", period: "P1", timeStr: "01:00", playerNo: 9 }),
      ev({ id: "g2", type: "goal", actorRole: "ovr", team: "home", period: "P2", timeStr: "01:00", playerNo: 9 }),
      ev({ id: "g3", type: "goal", actorRole: "ovr", team: "away", period: "P2", timeStr: "02:00", playerNo: 10 }),
      ev({ id: "g4", type: "goal", actorRole: "ovr", team: "away", period: "P3", timeStr: "03:00", playerNo: 10 }),
      ev({ id: "t1", type: "clock", clockKind: "tick", actorRole: "tidtagare", remainingSec: 70, period: "P3" }),
      ev({ id: "t2", type: "clock", clockKind: "tick", actorRole: "tidtagare", remainingSec: 59, period: "P3" }),
    ];
    const queue = deriveAnnouncements(log, DEFAULT_SERIES_RULES);
    const item = queue.items.find((row) => row.announcementKey === "one_minute_left:P3");
    expect(item?.text).toBe("Nu återstår 1 minut av perioden.");
  });

  it("8b P3 3-2 ger av matchen", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "g1", type: "goal", actorRole: "ovr", team: "home", period: "P1", timeStr: "01:00", playerNo: 9 }),
      ev({ id: "g2", type: "goal", actorRole: "ovr", team: "home", period: "P2", timeStr: "01:00", playerNo: 9 }),
      ev({ id: "g3", type: "goal", actorRole: "ovr", team: "home", period: "P3", timeStr: "01:00", playerNo: 9 }),
      ev({ id: "g4", type: "goal", actorRole: "ovr", team: "away", period: "P2", timeStr: "02:00", playerNo: 10 }),
      ev({ id: "g5", type: "goal", actorRole: "ovr", team: "away", period: "P3", timeStr: "03:00", playerNo: 10 }),
      ev({ id: "t1", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 70, period: "P3" }),
      ev({ id: "t2", type: "clock", clockKind: "tick", actorRole: "tidtagare", remainingSec: 59, period: "P3" }),
    ];
    const queue = deriveAnnouncements(log, DEFAULT_SERIES_RULES);
    expect(queue.items.find((row) => row.announcementKey === "one_minute_left:P3")?.text).toBe(
      "Nu återstår 1 minut av matchen."
    );
  });

  it("8c P3 2-2 utan förlängning ger av matchen", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "g1", type: "goal", actorRole: "ovr", team: "home", period: "P3", timeStr: "01:00", playerNo: 9 }),
      ev({ id: "g2", type: "goal", actorRole: "ovr", team: "away", period: "P3", timeStr: "02:00", playerNo: 10 }),
      ev({ id: "t1", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 70, period: "P3" }),
      ev({ id: "t2", type: "clock", clockKind: "tick", actorRole: "tidtagare", remainingSec: 59, period: "P3" }),
    ];
    const queue = deriveAnnouncements(log, SERIES_WITHOUT_OVERTIME);
    expect(queue.items.find((row) => row.announcementKey === "one_minute_left:P3")?.text).toBe(
      "Nu återstår 1 minut av matchen."
    );
  });

  it("8d OT 2-2 med straffläggning ger av förlängningen", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "g1", type: "goal", actorRole: "ovr", team: "home", period: "P1", timeStr: "01:00", playerNo: 9 }),
      ev({ id: "g2", type: "goal", actorRole: "ovr", team: "away", period: "P1", timeStr: "02:00", playerNo: 10 }),
      ev({ id: "adv", type: "period_advance", actorRole: "tidtagare", nextPeriod: "OT" }),
      ev({ id: "t1", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 70, period: "OT" }),
      ev({ id: "t2", type: "clock", clockKind: "tick", actorRole: "tidtagare", remainingSec: 59, period: "OT" }),
    ];
    const queue = deriveAnnouncements(log, DEFAULT_SERIES_RULES);
    expect(queue.items.find((row) => row.announcementKey === "one_minute_left:OT")?.text).toBe(
      "Nu återstår 1 minut av förlängningen."
    );
  });

  it("8e mål efter 01:00 ändrar inte redan härledd text", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "g1", type: "goal", actorRole: "ovr", team: "home", period: "P3", timeStr: "01:00", playerNo: 9 }),
      ev({ id: "g2", type: "goal", actorRole: "ovr", team: "away", period: "P3", timeStr: "02:00", playerNo: 10 }),
      ev({ id: "t1", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 70, period: "P3" }),
      ev({ id: "t2", type: "clock", clockKind: "tick", actorRole: "tidtagare", remainingSec: 59, period: "P3" }),
      ev({ id: "g3", type: "goal", actorRole: "ovr", team: "home", period: "P3", timeStr: "19:10", playerNo: 9 }),
    ];
    const queue = deriveAnnouncements(log, DEFAULT_SERIES_RULES);
    expect(queue.items.filter((row) => row.announcementKey === "one_minute_left:P3")).toHaveLength(1);
    expect(queue.items.find((row) => row.announcementKey === "one_minute_left:P3")?.text).toBe(
      "Nu återstår 1 minut av perioden."
    );
  });

  it("9a slutförd inmatning 30 s efter start godtas", () => {
    resetFixtureSeq();
    const stop = ev({
      id: "S1",
      type: "clock",
      clockKind: "stop",
      actorRole: "tidtagare",
      remainingSec: 1100,
      period: "P1",
      recordedAt: "2026-12-22T18:00:00.000Z",
    });
    const start = ev({
      id: "e-start2",
      type: "clock",
      clockKind: "start",
      actorRole: "tidtagare",
      remainingSec: 1100,
      period: "P1",
      hubSeq: 5,
      recordedAt: "2026-12-22T18:00:10.000Z",
    });
    const log = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr", hubSeq: 1 }),
      ev({ id: "e-start", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 1200, hubSeq: 2 }),
      { ...stop, hubSeq: 3 },
      start,
    ];
    const goal = ev({
      id: "e-goal",
      type: "goal",
      actorRole: "ovr",
      team: "home",
      period: "P1",
      timeStr: "01:40",
      playerNo: 9,
      clockStopEventId: "S1",
      inputOpenedAfterHubSeq: 3,
    });
    const result = validateEvent(goal, ctxFor(log, "ovr", { nowMonotonicMs: Date.parse("2026-12-22T18:00:40.000Z") }));
    expect(result.ok).toBe(true);
  });

  it("9b 121 s efter start ger INPUT_WINDOW_CLOSED", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr", hubSeq: 1 }),
      ev({ id: "e-start", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 1200, hubSeq: 2 }),
      ev({
        id: "S1",
        type: "clock",
        clockKind: "stop",
        actorRole: "tidtagare",
        remainingSec: 1100,
        hubSeq: 3,
      }),
      ev({
        id: "e-start2",
        type: "clock",
        clockKind: "start",
        actorRole: "tidtagare",
        remainingSec: 1100,
        hubSeq: 5,
        recordedAt: "2026-12-22T18:00:10.000Z",
      }),
    ];
    const goal = ev({
      id: "e-goal",
      type: "goal",
      actorRole: "ovr",
      team: "home",
      period: "P1",
      timeStr: "01:40",
      playerNo: 9,
      clockStopEventId: "S1",
      inputOpenedAfterHubSeq: 3,
    });
    const result = validateEvent(goal, ctxFor(log, "ovr", { nowMonotonicMs: Date.parse("2026-12-22T18:02:11.000Z") }));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("INPUT_WINDOW_CLOSED");
  });

  it("9c nytt stopp innan målet avvisas", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr", hubSeq: 1 }),
      ev({ id: "e-start", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 1200, hubSeq: 2 }),
      ev({ id: "S1", type: "clock", clockKind: "stop", actorRole: "tidtagare", remainingSec: 1100, hubSeq: 3 }),
      ev({
        id: "e-start2",
        type: "clock",
        clockKind: "start",
        actorRole: "tidtagare",
        remainingSec: 1100,
        hubSeq: 5,
        recordedAt: "2026-12-22T18:00:10.000Z",
      }),
      ev({ id: "S2", type: "clock", clockKind: "stop", actorRole: "tidtagare", remainingSec: 1090, hubSeq: 6 }),
      ev({
        id: "e-start3",
        type: "clock",
        clockKind: "start",
        actorRole: "tidtagare",
        remainingSec: 1090,
        hubSeq: 7,
        recordedAt: "2026-12-22T18:00:20.000Z",
      }),
    ];
    const goal = ev({
      id: "e-goal",
      type: "goal",
      actorRole: "ovr",
      team: "home",
      period: "P1",
      timeStr: "01:40",
      playerNo: 9,
      clockStopEventId: "S1",
      inputOpenedAfterHubSeq: 3,
    });
    const result = validateEvent(goal, ctxFor(log, "ovr", { nowMonotonicMs: Date.parse("2026-12-22T18:00:40.000Z") }));
    expect(result.ok).toBe(false);
  });

  it("9d guide öppnad efter clock:start avvisas", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr", hubSeq: 1 }),
      ev({ id: "e-start", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 1200, hubSeq: 2 }),
      ev({ id: "S1", type: "clock", clockKind: "stop", actorRole: "tidtagare", remainingSec: 1100, hubSeq: 3 }),
      ev({
        id: "e-start2",
        type: "clock",
        clockKind: "start",
        actorRole: "tidtagare",
        remainingSec: 1100,
        hubSeq: 5,
        recordedAt: "2026-12-22T18:00:10.000Z",
      }),
    ];
    const goal = ev({
      id: "e-goal",
      type: "goal",
      actorRole: "ovr",
      team: "home",
      period: "P1",
      timeStr: "01:40",
      playerNo: 9,
      clockStopEventId: "S1",
      inputOpenedAfterHubSeq: 5,
    });
    const result = validateEvent(goal, ctxFor(log, "ovr", { nowMonotonicMs: Date.parse("2026-12-22T18:00:40.000Z") }));
    expect(result.ok).toBe(false);
  });

  it("9e tidtagare eller bås ger ERR_ROLE", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr", hubSeq: 1 }),
      ev({ id: "e-start", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 1200, hubSeq: 2 }),
      ev({ id: "S1", type: "clock", clockKind: "stop", actorRole: "tidtagare", remainingSec: 1100, hubSeq: 3 }),
      ev({
        id: "e-start2",
        type: "clock",
        clockKind: "start",
        actorRole: "tidtagare",
        remainingSec: 1100,
        hubSeq: 5,
        recordedAt: "2026-12-22T18:00:10.000Z",
      }),
    ];
    const goal = ev({
      id: "e-goal",
      type: "goal",
      actorRole: "tidtagare",
      team: "home",
      period: "P1",
      timeStr: "01:40",
      playerNo: 9,
      clockStopEventId: "S1",
      inputOpenedAfterHubSeq: 3,
    });
    const result = validateEvent(goal, ctxFor(log, "tidtagare"));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("ERR_ROLE");
  });

  it("9f i SHOOTOUT avvisas inmatning", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      ev({ id: "so", type: "shootout_start", actorRole: "tidtagare", rounds: 3 }),
    ];
    const projection = projectMatch(
      [
        ...log.slice(0, 1),
        ev({ id: "end-ot", type: "clock", clockKind: "stop", actorRole: "tidtagare", remainingSec: 0, period: "OT" }),
        ev({ id: "so", type: "shootout_start", actorRole: "tidtagare", rounds: 3 }),
      ],
      DEFAULT_SERIES_RULES,
      readyMeta()
    );
    void projection;
    const goal = ev({
      id: "e-goal",
      type: "goal",
      actorRole: "ovr",
      team: "home",
      period: "OT",
      timeStr: "05:00",
      playerNo: 9,
    });
    const forced = ctxFor(log, "ovr");
    forced.projection.mode = "SHOOTOUT";
    const result = validateEvent(goal, forced);
    expect(result.ok).toBe(false);
  });

  it("10 reservklocka kräver reserve true och dubbel start avvisas", () => {
    const log = baseReadyLog();
    const stopNoReserve = ev({
      id: "e-stop",
      type: "clock",
      clockKind: "stop",
      actorRole: "ovr",
      remainingSec: 1100,
    });
    const denied = validateEvent(stopNoReserve, ctxFor(log, "ovr"));
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.code).toBe("ERR_ROLE");

    const stopReserve = { ...stopNoReserve, reserve: true };
    const allowed = validateEvent(stopReserve, ctxFor(log, "ovr"));
    expect(allowed.ok).toBe(true);

    const startAgain = ev({
      id: "e-start-again",
      type: "clock",
      clockKind: "start",
      actorRole: "ovr",
      reserve: true,
      remainingSec: 1100,
    });
    const dup = validateEvent(startAgain, ctxFor(log, "ovr"));
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.code).toBe("ERR_INVALID_STATE");
  });

  it("11 straffläggning: lika ger ERR_NO_WINNER, avgjord godtas, otillåtna typer avvisas", () => {
    resetFixtureSeq();
    const attemptsEqual: PilotEvent[] = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      ev({ id: "so", type: "shootout_start", actorRole: "tidtagare", rounds: 3 }),
      ev({ id: "a1", type: "shootout_attempt", actorRole: "ovr", team: "home", round: 1, playerNo: 9, goalieNo: 35, result: "goal" }),
      ev({ id: "a2", type: "shootout_attempt", actorRole: "ovr", team: "away", round: 1, playerNo: 10, goalieNo: 1, result: "goal" }),
    ];
    const forced = ctxFor(attemptsEqual, "ovr");
    forced.projection.mode = "SHOOTOUT";
    forced.projection.shootoutAttempts = [
      { eventId: "a1", team: "home", round: 1, playerNo: 9, goalieNo: 35, result: "goal" },
      { eventId: "a2", team: "away", round: 1, playerNo: 10, goalieNo: 1, result: "goal" },
    ];
    forced.projection.shootoutRounds = 3;
    const endEqual = ev({
      id: "end",
      type: "match_end",
      actorRole: "ovr",
      decidedBy: "shootout",
      finalScore: { home: 1, away: 1 },
    });
    const noWinner = validateEvent(endEqual, forced);
    expect(noWinner.ok).toBe(false);
    if (!noWinner.ok) expect(noWinner.code).toBe("ERR_NO_WINNER");

    forced.projection.shootoutAttempts = [
      { eventId: "a1", team: "home", round: 1, playerNo: 9, goalieNo: 35, result: "goal" },
      { eventId: "a2", team: "away", round: 1, playerNo: 10, goalieNo: 1, result: "miss" },
      { eventId: "a3", team: "home", round: 2, playerNo: 8, goalieNo: 35, result: "goal" },
      { eventId: "a4", team: "away", round: 2, playerNo: 11, goalieNo: 1, result: "miss" },
      { eventId: "a5", team: "home", round: 3, playerNo: 7, goalieNo: 35, result: "miss" },
      { eventId: "a6", team: "away", round: 3, playerNo: 12, goalieNo: 1, result: "miss" },
    ];
    const endWin = validateEvent(endEqual, forced);
    expect(endWin.ok).toBe(true);

    for (const type of ["goal", "shot", "penalty"] as const) {
      const bad = ev({ id: "bad-" + type, type, actorRole: "ovr", team: "home", period: "OT", timeStr: "05:00", playerNo: 9, minutes: 2, offenceCode: "HOOKING" });
      const result = validateEvent(bad, forced);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe("ERR_INVALID_STATE");
    }
    const clockStart = ev({
      id: "clk",
      type: "clock",
      clockKind: "start",
      actorRole: "tidtagare",
      remainingSec: 10,
    });
    const clockDenied = validateEvent(clockStart, { ...forced, sessionRole: "tidtagare", sessionPseudonym: "p-tidtagare" });
    expect(clockDenied.ok).toBe(false);

    resetFixtureSeq();
    const shootoutLog: PilotEvent[] = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      ev({ id: "st", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 10, period: "OT" }),
      ev({ id: "sp", type: "clock", clockKind: "stop", actorRole: "tidtagare", remainingSec: 0, period: "OT" }),
      ev({ id: "so", type: "shootout_start", actorRole: "tidtagare", rounds: 3 }),
      ev({ id: "a1", type: "shootout_attempt", actorRole: "ovr", team: "home", round: 1, playerNo: 9, goalieNo: 35, result: "goal" }),
      ev({ id: "a2", type: "shootout_attempt", actorRole: "ovr", team: "away", round: 1, playerNo: 10, goalieNo: 1, result: "goal" }),
      ev({
        id: "am",
        type: "amend",
        actorRole: "ovr",
        correctsEventId: "a2",
        reasonCode: "ENTRY_ERROR",
        duringRunningClock: false,
        patch: { result: "miss" },
      }),
    ];
    const amended = projectMatch(shootoutLog, DEFAULT_SERIES_RULES, readyMeta());
    expect(amended.shootoutAttempts.find((row) => row.eventId === "a2")?.result).toBe("miss");
  });

  it("12 demospärr: dataMode live utan hårdvarunyckel ger HW_KEY_REQUIRED", () => {
    const result = createMatch(
      {
        matchId: "live-1",
        dataMode: "live",
        homeName: "Hemmalaget",
        awayName: "Bortalaget",
        rulesVersion: "SIF-2025-2026-r1",
      },
      { hardwareBound: false }
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("HW_KEY_REQUIRED");
  });

  it("13 LA2 spärren går inte att slå av med flagga miljövariabel eller inställning", () => {
    const previous = { ...process.env };
    process.env.OVR_ALLOW_LIVE = "1";
    process.env.HW_KEY_REQUIRED = "0";
    process.env.ALLOW_SOFTWARE_KEY_LIVE = "true";
    try {
      const result = createMatch(
        {
          matchId: "live-2",
          dataMode: "live",
          homeName: "Hemmalaget",
          awayName: "Bortalaget",
          rulesVersion: "SIF-2025-2026-r1",
        },
        { hardwareBound: false }
      );
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe("HW_KEY_REQUIRED");
    } finally {
      process.env = previous;
    }
    const source = readFileSync(resolve("src/domain/createMatch.ts"), "utf8");
    const matches = source.match(/HW_KEY_REQUIRED/g) ?? [];
    expect(matches.length).toBeGreaterThanOrEqual(1);
    expect(source.includes("assertLiveMatchAllowed")).toBe(true);
    expect(source.includes("process.env")).toBe(false);
    expect(createMatch.toString().includes("assertLiveMatchAllowed")).toBe(true);
  });

  it("14 LA1 inga riktiga lagnamn i demodata fixturer golden-filer och testkod", () => {
    const names = loadForbiddenTeamNames();
    expect(names.length).toBeGreaterThan(20);
    const roots = [
      resolve("seed-matches.json"),
      resolve("src/demoData.ts"),
      resolve("src/domain/testFixtures.ts"),
      resolve("golden"),
      resolve("hub"),
    ];
    const files: string[] = [];
    const walk = (path: string) => {
      let st;
      try {
        st = statSync(path);
      } catch {
        return;
      }
      if (st.isDirectory()) {
        for (const entry of readdirSync(path)) walk(join(path, entry));
        return;
      }
      files.push(path);
    };
    for (const root of roots) walk(root);
    const testFiles: string[] = [];
    const walkTests = (path: string) => {
      for (const entry of readdirSync(path)) {
        const full = join(path, entry);
        const st = statSync(full);
        if (st.isDirectory()) walkTests(full);
        else if (entry.endsWith(".test.ts") || entry.endsWith(".test.tsx")) testFiles.push(full);
      }
    };
    walkTests(resolve("src"));
    try {
      walkTests(resolve("hub"));
    } catch {
      // hub/ finns först i senare PR.
    }
    const hits: string[] = [];
    for (const file of [...files, ...testFiles]) {
      if (file.endsWith("pilotSpec.test.ts")) {
        // Test 14 får läsa listan men inte innehålla lagnamn i fixturer.
      }
      const text = readFileSync(file, "utf8");
      const found = findForbiddenHits(text, names);
      if (found.length > 0) hits.push(file + ": " + found.join(", "));
    }
    expect(hits).toEqual([]);
  });
});

describe("spec 6.4 gallring", () => {
  const created = Date.parse("2026-12-01T10:00:00.000Z");

  it("3 match som aldrig blivit match_ready: hubb 14 d, klient 7 d efter createdAt", () => {
    const start = matchStartMs({ createdAt: "2026-12-01T10:00:00.000Z" });
    expect(start).toBe(created);
    expect(
      hubMustWarnUnsubmitted({
        nowMs: created + HUB_UNSUBMITTED_MS - HUB_WARN_BEFORE_UNSUBMITTED_MS,
        matchStartMs: created,
        signedAndSubmittedAtMs: null,
      })
    ).toBe(true);
    expect(
      hubMustPurge({
        nowMs: created + HUB_UNSUBMITTED_MS + 60_000,
        matchStartMs: created,
        signedAndSubmittedAtMs: null,
      })
    ).toBe(true);
    expect(
      clientMustPurge({
        nowMs: created + CLIENT_HARD_LIMIT_MS + 60_000,
        clientMatchStartMs: created,
        hubMatchStartMs: null,
        signedAndSubmittedAtMs: null,
        signedPurgeSignal: false,
      })
    ).toBe(true);
  });

  it("3b match där klockan aldrig startat: 7 d + 1 min efter match_ready", () => {
    const ready = Date.parse("2026-12-02T10:00:00.000Z");
    const start = matchStartMs({
      createdAt: "2026-12-01T10:00:00.000Z",
      matchReadyAt: "2026-12-02T10:00:00.000Z",
    });
    expect(start).toBe(ready);
    expect(
      clientMustPurge({
        nowMs: ready + CLIENT_HARD_LIMIT_MS + 60_000,
        clientMatchStartMs: ready,
        hubMatchStartMs: ready,
        signedAndSubmittedAtMs: null,
        signedPurgeSignal: false,
      })
    ).toBe(true);
  });

  it("3c samma ankare som 3 för match utan match_ready", () => {
    const start = matchStartMs({ createdAt: "2026-12-01T10:00:00.000Z" });
    expect(
      hubMustPurge({
        nowMs: start + HUB_UNSUBMITTED_MS + 60_000,
        matchStartMs: start,
        signedAndSubmittedAtMs: null,
      })
    ).toBe(true);
  });

  it("3d F1 hubbens tid tidigare: klienten töms vid T-2h+7d", () => {
    const t = Date.parse("2026-12-10T12:00:00.000Z");
    const hub = t - 2 * 60 * 60 * 1000;
    expect(
      clientMustPurge({
        nowMs: hub + CLIENT_HARD_LIMIT_MS,
        clientMatchStartMs: t,
        hubMatchStartMs: hub,
        signedAndSubmittedAtMs: null,
        signedPurgeSignal: false,
      })
    ).toBe(true);
    expect(
      clientMustPurge({
        nowMs: hub + CLIENT_HARD_LIMIT_MS - 1,
        clientMatchStartMs: t,
        hubMatchStartMs: hub,
        signedAndSubmittedAtMs: null,
        signedPurgeSignal: false,
      })
    ).toBe(false);
  });

  it("3e F1 hubbens tid senare: fristen förlängs inte", () => {
    const t = Date.parse("2026-12-10T12:00:00.000Z");
    const hub = t + 2 * 60 * 60 * 1000;
    expect(
      clientMustPurge({
        nowMs: t + CLIENT_HARD_LIMIT_MS,
        clientMatchStartMs: t,
        hubMatchStartMs: hub,
        signedAndSubmittedAtMs: null,
        signedPurgeSignal: false,
      })
    ).toBe(true);
  });

  it("3f F1 ingen synk: töms 7 d efter egen match_ready eller createdAt", () => {
    const ready = Date.parse("2026-12-03T10:00:00.000Z");
    expect(
      clientMustPurge({
        nowMs: ready + CLIENT_HARD_LIMIT_MS,
        clientMatchStartMs: ready,
        hubMatchStartMs: null,
        signedAndSubmittedAtMs: null,
        signedPurgeSignal: false,
      })
    ).toBe(true);
    expect(
      clientMustPurge({
        nowMs: created + CLIENT_HARD_LIMIT_MS,
        clientMatchStartMs: created,
        hubMatchStartMs: null,
        signedAndSubmittedAtMs: null,
        signedPurgeSignal: false,
      })
    ).toBe(true);
  });

  it("3g inskickat utan signal: tömd 72 h + 1 min, inte vid 71 h 59 min", () => {
    const submitted = Date.parse("2026-12-10T12:00:00.000Z");
    expect(
      clientMustPurge({
        nowMs: submitted + CLIENT_AFTER_SUBMIT_MS - 60_000,
        clientMatchStartMs: submitted,
        hubMatchStartMs: submitted,
        signedAndSubmittedAtMs: submitted,
        signedPurgeSignal: false,
      })
    ).toBe(false);
    expect(
      clientMustPurge({
        nowMs: submitted + CLIENT_AFTER_SUBMIT_MS + 60_000,
        clientMatchStartMs: submitted,
        hubMatchStartMs: submitted,
        signedAndSubmittedAtMs: submitted,
        signedPurgeSignal: false,
      })
    ).toBe(true);
  });

  it("4 förfalskad osignerad signal tömmer ingenting", () => {
    expect(
      clientMustPurge({
        nowMs: created + 1000,
        clientMatchStartMs: created,
        hubMatchStartMs: created,
        signedAndSubmittedAtMs: null,
        signedPurgeSignal: false,
      })
    ).toBe(false);
  });
});

describe("P7 granskningsvillkor", () => {
  it("P7-1 sudden death ger ingen vinnare mitt i en omgång", () => {
    const attempts = [
      { eventId: "a1", team: "home" as const, round: 1, playerNo: 9, goalieNo: 35, result: "goal" as const },
      { eventId: "a2", team: "away" as const, round: 1, playerNo: 10, goalieNo: 1, result: "miss" as const },
      { eventId: "a3", team: "home" as const, round: 2, playerNo: 8, goalieNo: 35, result: "goal" as const },
      { eventId: "a4", team: "away" as const, round: 2, playerNo: 11, goalieNo: 1, result: "miss" as const },
      { eventId: "a5", team: "home" as const, round: 3, playerNo: 7, goalieNo: 35, result: "miss" as const },
      { eventId: "a6", team: "away" as const, round: 3, playerNo: 12, goalieNo: 1, result: "miss" as const },
      { eventId: "a7", team: "home" as const, round: 4, playerNo: 6, goalieNo: 35, result: "goal" as const },
    ];
    expect(shootoutWinner(attempts, 3, true)).toBeNull();
    const paired = [
      ...attempts,
      { eventId: "a8", team: "away" as const, round: 4, playerNo: 13, goalieNo: 1, result: "miss" as const },
    ];
    expect(shootoutWinner(paired, 3, true)).toBe("home");
  });

  it("P7-2 match_end avvisas efter tidig period och vid oavgjord OT med straffläggning", () => {
    resetFixtureSeq();
    const early = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      ev({ id: "st", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 10, period: "P1" }),
      ev({ id: "sp", type: "clock", clockKind: "stop", actorRole: "tidtagare", remainingSec: 0, period: "P1" }),
    ];
    const endEarly = ev({
      id: "end-early",
      type: "match_end",
      actorRole: "ovr",
      decidedBy: "regulation",
      finalScore: { home: 1, away: 0 },
    });
    const earlyResult = validateEvent(endEarly, ctxFor(early, "ovr"));
    expect(earlyResult.ok).toBe(false);

    resetFixtureSeq();
    const otTie = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      ev({ id: "st", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 10, period: "OT" }),
      ev({ id: "sp", type: "clock", clockKind: "stop", actorRole: "tidtagare", remainingSec: 0, period: "OT" }),
    ];
    const endOt = ev({
      id: "end-ot",
      type: "match_end",
      actorRole: "ovr",
      decidedBy: "overtime",
      finalScore: { home: 0, away: 0 },
    });
    const otResult = validateEvent(endOt, ctxFor(otTie, "ovr"));
    expect(otResult.ok).toBe(false);
    if (!otResult.ok) expect(otResult.code).toBe("ERR_NO_WINNER");
  });

  it("P7-3 avvisar okänt fält, ogiltig offenceCode i patch och ogiltig kind", () => {
    const log = baseReadyLog();
    const unknown = { ...ev({ id: "e-unk", type: "shot", actorRole: "ovr", team: "home", period: "P1", timeStr: "00:10" }), extra: "x" };
    const unknownResult = validateEvent(unknown as PilotEvent, ctxFor(log, "ovr"));
    expect(unknownResult.ok).toBe(false);

    const badPatch = ev({
      id: "e-am",
      type: "amend",
      actorRole: "ovr",
      correctsEventId: "e-ready",
      reasonCode: "ENTRY_ERROR",
      duringRunningClock: true,
      patch: { offenceCode: "NOT_A_CODE" as never },
    });
    const patchResult = validateEvent(badPatch, ctxFor(log, "ovr"));
    expect(patchResult.ok).toBe(false);

    const badKind = ev({
      id: "e-kind",
      type: "announcement_trigger",
      actorRole: "tidtagare",
      kind: "nope" as never,
    });
    const kindCtx = ctxFor(log, "tidtagare");
    kindCtx.meta = { ...readyMeta(), clockInput: "manual" };
    const kindResult = validateEvent(badKind, kindCtx);
    expect(kindResult.ok).toBe(false);
  });

  it("P7-4 klocka och rättelse spärras i FORBEREDELSE", () => {
    resetFixtureSeq();
    const prep: PilotEvent[] = [];
    const tick = ev({
      id: "tick",
      type: "clock",
      clockKind: "tick",
      actorRole: "tidtagare",
      remainingSec: 1200,
    });
    expect(validateEvent(tick, ctxFor(prep, "tidtagare")).ok).toBe(false);
    const amend = ev({
      id: "am",
      type: "amend",
      actorRole: "ovr",
      correctsEventId: "missing",
      reasonCode: "ENTRY_ERROR",
      duringRunningClock: false,
    });
    expect(validateEvent(amend, ctxFor(prep, "ovr")).ok).toBe(false);
  });
});

describe("tillståndsmaskin", () => {
  it("går från förberedelse till klar för start och klockan går", () => {
    resetFixtureSeq();
    const log = [
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr" }),
      ev({ id: "e-start", type: "clock", clockKind: "start", actorRole: "tidtagare", remainingSec: 1200 }),
    ];
    expect(projectMatch(log, DEFAULT_SERIES_RULES, readyMeta()).mode).toBe("KLOCKAN_GAR");
  });
});
