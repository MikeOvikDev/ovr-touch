import { describe, expect, it } from "vitest";
import { makeInitialState } from "./demoData";
import { SCHEMA_VERSION, upcastEvent, upcastEvents, upcastState } from "./schema";

function legacyGoal(extra: Record<string, unknown> = {}) {
  return {
    id: "ev_legacy",
    type: "goal",
    team: "home",
    period: "P1",
    time: "03:12",
    player: 11,
    assist1: 7,
    synced: false,
    ...extra,
  };
}

function savedState(extra: Record<string, unknown> = {}) {
  const fallback = makeInitialState();
  return {
    period: "P2",
    clockSec: 600,
    homeLineup: fallback.homeLineup,
    awayLineup: fallback.awayLineup,
    homeLocked: true,
    awayLocked: true,
    homeGoalie: 1,
    awayGoalie: 35,
    events: [
      {
        id: "ev_old",
        type: "shot",
        team: "away",
        period: "P2",
        time: "01:00",
        side: "sekretariat",
        synced: true,
      },
    ],
    activePenalties: [],
    offlineSim: false,
    lastSyncText: "Ej skickad ännu (demo)",
    ...extra,
  };
}

describe("uppcaster", () => {
  it("läser en äldre händelse utan schemaversion och med fälten time och player", () => {
    const result = upcastEvent(legacyGoal());
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value).toMatchObject({
      id: "ev_legacy",
      type: "goal",
      team: "home",
      period: "P1",
      timeStr: "03:12",
      playerNo: 11,
      assist1: 7,
      synced: false,
      schemaversion: SCHEMA_VERSION,
    });
  });

  it("läser camelCase-versionen schemaVersion när synced finns", () => {
    const result = upcastEvent({
      schemaVersion: 0,
      id: "ev_pen",
      type: "penalty",
      team: "away",
      period: "P2",
      timeStr: "10:00",
      playerNo: 10,
      minutes: 2,
      offence: "Hakning",
      synced: true,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.schemaversion).toBe(SCHEMA_VERSION);
    expect(result.value.synced).toBe(true);
  });

  it("avvisar en händelse med högre schemaversion än klienten förstår", () => {
    const result = upcastEvent(legacyGoal({ schemaversion: SCHEMA_VERSION + 1 }));
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.quarantine).toHaveLength(1);
  });

  it("avvisar saknat lag och saknad tid utan att fylla i standardvärden", () => {
    const missingTeam = upcastEvent(legacyGoal({ team: undefined }));
    const missingTime = upcastEvent({
      id: "ev_tid",
      type: "goal",
      team: "away",
      period: "P1",
      synced: true,
    });
    expect(missingTeam.ok).toBe(false);
    expect(missingTime.ok).toBe(false);
    if (!missingTeam.ok) expect(missingTeam.reason).toMatch(/lag/);
    if (!missingTime.ok) expect(missingTime.reason).toMatch(/tid/);
  });

  it("avvisar negativ, NaN och framtida schemaversion", () => {
    expect(upcastEvent(legacyGoal({ schemaversion: -1 })).ok).toBe(false);
    expect(upcastEvent(legacyGoal({ schemaversion: Number.NaN })).ok).toBe(false);
    expect(upcastEvent(legacyGoal({ schemaversion: SCHEMA_VERSION + 1 })).ok).toBe(false);
    expect(upcastState(savedState({ schemaversion: 0.5 })).ok).toBe(false);
  });

  it("lägger en trasig händelse i karantän i stället för att filtrera bort den", () => {
    const result = upcastEvents([
      legacyGoal({ id: "ev_ok" }),
      { id: "ev_trasig", type: "goal", period: "P1", timeStr: "01:00", synced: true },
    ]);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.quarantine).toHaveLength(1);
    expect(result.quarantine[0]?.path).toBe("events[1].team");
  });

  it("läser sparat demoläge utan schemaversion och behåller prototypens standardvärden för saknade tillval", () => {
    const loaded = upcastState(savedState());
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.value.schemaversion).toBe(SCHEMA_VERSION);
    expect(loaded.value.period).toBe("P2");
    expect(loaded.value.clockMode).toBe("down");
    expect(loaded.value.homeDefendsP1).toBe("sekretariat");
    expect(loaded.value.role).toBeNull();
    expect(loaded.value.events[0]).toMatchObject({
      id: "ev_old",
      timeStr: "01:00",
      schemaversion: SCHEMA_VERSION,
    });
    expect(loaded.value.otSkaters).toBe(3);
    expect(loaded.value.clockInput).toBe("simulated");
  });

  it("migrerar schemaversion 1 till 2 med uttryckliga v2-fält", () => {
    const fallback = makeInitialState();
    const loaded = upcastState({
      schemaversion: 1,
      period: "P1",
      clockSec: 1100,
      homeLineup: fallback.homeLineup,
      awayLineup: fallback.awayLineup,
      homeLocked: true,
      awayLocked: true,
      homeGoalie: 1,
      awayGoalie: 35,
      events: [],
      activePenalties: [
        {
          id: "pen_old",
          eventId: "ev_old",
          team: "home",
          playerNo: 4,
          minutes: 2,
          offence: "Hakning",
          remainingSec: 80,
          countsShorthanded: true,
        },
      ],
      offlineSim: false,
      lastSyncText: "Ej skickad ännu (demo)",
    });
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.value.schemaversion).toBe(SCHEMA_VERSION);
    expect(loaded.value.activePenalties[0]?.serving).toBe(true);
    expect(loaded.value.otSkaters).toBe(3);
    expect(loaded.value.clockInput).toBe("simulated");
  });

  it("avvisar version 2 som saknar serving, övertidsnumerär eller klockkälla", () => {
    const base = makeInitialState();
    expect(upcastState({ ...base, otSkaters: undefined }).ok).toBe(false);
    expect(upcastState({ ...base, clockInput: undefined }).ok).toBe(false);
    expect(
      upcastState({
        ...base,
        activePenalties: [
          {
            id: "pen_v2",
            eventId: "ev_v2",
            team: "home",
            playerNo: 4,
            minutes: 2,
            offence: "Hakning",
            remainingSec: 80,
            countsShorthanded: true,
          },
        ],
      }).ok
    ).toBe(false);
  });

  it("avvisar ogiltig serving och ogiltig klockkälla i stället för att fylla i dem", () => {
    const base = makeInitialState();
    expect(upcastState({ ...base, clockInput: "tavla" }).ok).toBe(false);
    expect(upcastState({ ...base, otSkaters: 5 }).ok).toBe(false);
    expect(
      upcastState({
        ...base,
        schemaversion: 1,
        activePenalties: [
          {
            id: "pen_bad",
            eventId: "ev_bad",
            team: "away",
            playerNo: 8,
            minutes: 2,
            offence: "Hakning",
            remainingSec: 40,
            countsShorthanded: true,
            serving: "ja",
          },
        ],
      }).ok
    ).toBe(false);
  });

  it("avvisar en klockkorrigering utan correctsEventId", () => {
    const result = upcastEvent({
      id: "ev_correct",
      type: "clock",
      team: "home",
      period: "P1",
      timeStr: "00:00",
      fromSec: 1200,
      toSec: 1100,
      clockKind: "correct",
      actorRole: "tidtagare",
      recordedAt: "2026-12-22T14:00:00.000Z",
      synced: true,
    });
    expect(result.ok).toBe(false);
  });

  it("avvisar matchläge med ogiltig klocka i stället för att använda fallback", () => {
    expect(upcastState(savedState({ clockSec: -1 })).ok).toBe(false);
    expect(upcastState(savedState({ clockSec: Number.NaN })).ok).toBe(false);
  });

  it("läser speakerns kvitterade händelse-id", () => {
    const loaded = upcastState(savedState({ speakerAckedIds: ["ev_goal", "ev_pen"] }));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.value.speakerAckedIds).toEqual(["ev_goal", "ev_pen"]);
  });

  it("avvisar ogiltiga kvitterade speaker-id i stället för att fylla i tyst", () => {
    expect(upcastState(savedState({ speakerAckedIds: ["ev_goal", 12, "ev_pen"] })).ok).toBe(false);
    expect(upcastState(savedState({ speakerAckedIds: "ev_goal" })).ok).toBe(false);
  });

  it("läser båsets valda lag och avvisar ogiltiga värden", () => {
    const loaded = upcastState(savedState({ boxTeam: "away" }));
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.value.boxTeam).toBe("away");
    expect(upcastState(savedState({ boxTeam: "sekretariat" })).ok).toBe(false);
  });

  it("läser ett återställningsstopp och avvisar en ogiltig markering", () => {
    const loaded = upcastEvent({
      id: "ev_recovery",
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
    });
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;
    expect(loaded.value.reason).toBe("recovery");
    expect(
      upcastEvent({
        id: "ev_bad_reason",
        type: "clock",
        team: "home",
        period: "P1",
        timeStr: "01:00",
        fromSec: 1140,
        toSec: 1140,
        clockKind: "stop",
        reason: "annan",
        synced: true,
      }).ok
    ).toBe(false);
  });

  it("avvisar ett skott utan lag i stället för att gissa laget", () => {
    const result = upcastEvent({
      id: "ev_shot",
      type: "shot",
      period: "P1",
      timeStr: "01:00",
      side: "sekretariat",
      synced: true,
    });
    expect(result.ok).toBe(false);
  });

});
