import { describe, expect, it } from "vitest";
import { makeInitialState } from "./demoData";
import { SCHEMA_VERSION, upcastEvent, upcastState } from "./schema";

describe("uppcaster", () => {
  it("läser en äldre händelse utan schemaversion och med fälten time och player", () => {
    const event = upcastEvent({
      id: "ev_legacy",
      type: "goal",
      team: "home",
      period: "P1",
      time: "03:12",
      player: 11,
      assist1: 7,
      synced: false,
    });
    expect(event).toMatchObject({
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

  it("läser camelCase-versionen schemaVersion som äldre alias", () => {
    const event = upcastEvent({
      schemaVersion: 0,
      id: "ev_pen",
      type: "penalty",
      team: "away",
      period: "P2",
      timeStr: "10:00",
      playerNo: 10,
      minutes: 2,
      offence: "Hakning",
    });
    expect(event?.schemaversion).toBe(SCHEMA_VERSION);
    expect(event?.synced).toBe(true);
  });

  it("avvisar en händelse med högre schemaversion än klienten förstår", () => {
    expect(
      upcastEvent({
        schemaversion: SCHEMA_VERSION + 1,
        id: "ev_future",
        type: "goal",
        team: "home",
        period: "P1",
        timeStr: "01:00",
        synced: true,
      })
    ).toBeNull();
  });

  it("läser sparat demoläge utan schemaversion och fyller i prototypens standardvärden", () => {
    const fallback = makeInitialState();
    const loaded = upcastState(
      {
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
          },
        ],
        activePenalties: [],
        offlineSim: false,
        lastSyncText: "Ej skickad ännu (demo)",
      },
      fallback
    );
    expect(loaded?.schemaversion).toBe(SCHEMA_VERSION);
    expect(loaded?.period).toBe("P2");
    expect(loaded?.clockMode).toBe("down");
    expect(loaded?.homeDefendsP1).toBe("sekretariat");
    expect(loaded?.role).toBeNull();
    expect(loaded?.events[0]).toMatchObject({
      id: "ev_old",
      timeStr: "01:00",
      schemaversion: SCHEMA_VERSION,
    });
  });
});
