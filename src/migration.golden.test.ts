import { describe, expect, it } from "vitest";
import { makeInitialState } from "./demoData";
import { SCHEMA_VERSION, upcastState } from "./schema";

/** Fast äldre demoläge. Migreringen ska ge exakt samma aktuella läge varje gång. */
const LEGACY_SAVE = {
  period: "P1",
  clockSec: 1190,
  homeLineup: makeInitialState().homeLineup,
  awayLineup: makeInitialState().awayLineup,
  homeLocked: true,
  awayLocked: true,
  homeGoalie: 1,
  awayGoalie: 35,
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
  offlineSim: false,
  lastSyncText: "Ej skickad ännu (demo)",
};

const GOLDEN_MIGRATED = {
  schemaversion: SCHEMA_VERSION,
  period: "P1",
  clockSec: 1190,
  homeLineup: makeInitialState().homeLineup,
  awayLineup: makeInitialState().awayLineup,
  homeLocked: true,
  awayLocked: true,
  homeGoalie: 1,
  awayGoalie: 35,
  events: [
    {
      id: "ev_legacy_goal",
      type: "goal",
      team: "away",
      period: "P1",
      timeStr: "00:10",
      playerNo: 18,
      synced: true,
      schemaversion: SCHEMA_VERSION,
    },
  ],
  activePenalties: [],
  offlineSim: false,
  lastSyncText: "Ej skickad ännu (demo)",
  clockMode: "down",
  homeDefendsP1: "sekretariat",
  otHomeDefends: null,
  sidesOk: false,
  role: null,
  otSkaters: 3,
  clockInput: "simulated",
};

describe("golden-test för migrering", () => {
  it("lyfter ett fast äldre demoläge till samma aktuella schema varje gång", () => {
    const first = upcastState(LEGACY_SAVE);
    const second = upcastState(LEGACY_SAVE);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    if (!first.ok || !second.ok) return;
    expect(first.value).toEqual(GOLDEN_MIGRATED);
    expect(second.value).toEqual(first.value);
  });
});
