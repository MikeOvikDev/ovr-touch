import { describe, expect, it } from "vitest";
import type { ActivePenalty, MatchEvent } from "./matchLogic";
import {
  boxTeamForRole,
  canControlClock,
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

  it("visar bara hemmalagets utvisningar när hemmalaget försvarar båsets sida", () => {
    expect(boxTeamForRole("boxSekretariat", "P1", "sekretariat", 3, null)).toBe("home");
    expect(penaltiesForBox(pens, "boxSekretariat", "P1", "sekretariat", 3, null).map((p) => p.id)).toEqual([
      "h1",
      "h2",
    ]);
  });

  it("visar bara bortalagets utvisningar i det andra båset", () => {
    expect(boxTeamForRole("boxBortre", "P1", "sekretariat", 3, null)).toBe("away");
    expect(penaltiesForBox(pens, "boxBortre", "P1", "sekretariat", 3, null).map((p) => p.id)).toEqual(["a1"]);
  });

  it("byter lag när lagen byter sida i period 2", () => {
    expect(boxTeamForRole("boxSekretariat", "P2", "sekretariat", 3, null)).toBe("away");
    expect(penaltiesForBox(pens, "boxSekretariat", "P2", "sekretariat", 3, null).map((p) => p.id)).toEqual(["a1"]);
    expect(penaltiesForBox(pens, "boxBortre", "P2", "sekretariat", 3, null).map((p) => p.id)).toEqual(["h1", "h2"]);
  });

  it("följer OT-sidan när den är satt", () => {
    expect(boxTeamForRole("boxSekretariat", "OT", "sekretariat", 3, "bortre")).toBe("away");
  });

  it("ger tom lista för roller som inte sitter i ett bås", () => {
    expect(penaltiesForBox(pens, "ovr", "P1", "sekretariat", 3, null)).toEqual([]);
    expect(penaltiesForBox(pens, "speaker", "P1", "sekretariat", 3, null)).toEqual([]);
    expect(penaltiesForBox(pens, null, "P1", "sekretariat", 3, null)).toEqual([]);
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
