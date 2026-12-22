import { describe, expect, it } from "vitest";
import { defendingTeam, type ActivePenalty, type MatchEvent } from "./matchLogic";
import {
  canControlClock,
  isBoxRole,
  isPenaltyExpiringSoon,
  isSpeakerAcked,
  penaltiesForBox,
  unreadSpeakerEvents,
} from "./roleUx";

function penalty(id: string, team: "home" | "away", remainingSec: number): ActivePenalty {
  return {
    id,
    eventId: "ev_" + id,
    team,
    playerNo: team === "home" ? 11 : 10,
    minutes: 2,
    offence: "Hakning",
    remainingSec,
    countsShorthanded: true,
  };
}

function event(id: string, type: MatchEvent["type"]): MatchEvent {
  return {
    id,
    type,
    team: "home",
    period: "P1",
    timeStr: "01:00",
    synced: true,
  };
}

describe("båsfiltrerade utvisningar", () => {
  const pens = [penalty("h1", "home", 40), penalty("a1", "away", 8), penalty("h2", "home", 9)];

  it("visar bara det valda lagets utvisningar", () => {
    expect(penaltiesForBox(pens, "home").map((p) => p.id)).toEqual(["h1", "h2"]);
    expect(penaltiesForBox(pens, "away").map((p) => p.id)).toEqual(["a1"]);
  });

  it("behåller det valda laget när lagen byter sida mellan perioderna", () => {
    const chosen: "home" | "away" = "home";
    expect(defendingTeam("sekretariat", "P1", "sekretariat", 3, null)).toBe("home");
    expect(defendingTeam("sekretariat", "P2", "sekretariat", 3, null)).toBe("away");
    expect(defendingTeam("sekretariat", "P3", "sekretariat", 3, null)).toBe("home");
    expect(penaltiesForBox(pens, chosen).map((p) => p.id)).toEqual(["h1", "h2"]);
    expect(penaltiesForBox(pens, chosen).some((p) => p.team === "away")).toBe(false);
  });

  it("ger tom lista innan ett lag har valts", () => {
    expect(penaltiesForBox(pens, null)).toEqual([]);
    expect(penaltiesForBox(pens, undefined)).toEqual([]);
  });

  it("känner igen båsrollerna", () => {
    expect(isBoxRole("boxSekretariat")).toBe(true);
    expect(isBoxRole("boxBortre")).toBe(true);
    expect(isBoxRole("ovr")).toBe(false);
    expect(isBoxRole("speaker")).toBe(false);
  });

  it("varnar när högst 10 sekunder återstår", () => {
    expect(isPenaltyExpiringSoon(11)).toBe(false);
    expect(isPenaltyExpiringSoon(10)).toBe(true);
    expect(isPenaltyExpiringSoon(1)).toBe(true);
    expect(isPenaltyExpiringSoon(0)).toBe(false);
  });
});

describe("rollås för klockan", () => {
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

describe("speakerkvittering", () => {
  it("köar olästa utrop i tidsordning och hoppar över skott och klocka", () => {
    const events = [event("ny", "goal"), event("skott", "shot"), event("klocka", "clock"), event("gammal", "penalty")];
    expect(unreadSpeakerEvents(events, []).map((e) => e.id)).toEqual(["gammal", "ny"]);
    expect(unreadSpeakerEvents(events, ["gammal"]).map((e) => e.id)).toEqual(["ny"]);
    expect(isSpeakerAcked("gammal", ["gammal"])).toBe(true);
    expect(isSpeakerAcked("ny", ["gammal"])).toBe(false);
  });
});
