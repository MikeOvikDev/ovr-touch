import { SCHEMA_VERSION } from "./schema";
import type { CueKey, DemoState, MusicState, PauseState, Player } from "./types";

export const TRACKS = [
  "Låt 1 – Uppvärmning",
  "Låt 2 – Pausmusik",
  "Låt 3 – Periodslut",
  "Låt 4 – Timeout-trumma",
  "Låt 5 – Målfanfar Hemma",
  "Låt 6 – Mål Borta (kort)",
  "Låt 7 – Utvisning",
  "Låt 8 – Publiken upp",
];

export const CUE_LABELS: Record<CueKey, string> = {
  paus: "Klocka stoppad (paus)",
  periodslut: "Periodslut",
  timeout: "Timeout",
  malHemma: "Mål Hemma",
  malBorta: "Mål Borta",
  utvisning: "Utvisning",
};

export const DEFAULT_MUSIC: MusicState = {
  auto: true,
  playing: null,
  map: { paus: 1, periodslut: 2, timeout: 3, malHemma: 4, malBorta: 5, utvisning: 6 },
};

export const DEFAULT_PAUSE: PauseState = {
  active: false,
  remaining: 900,
  length: 900,
  mode: "random",
  selected: [1, 7],
  shuffle: false,
  order: [],
};

export const PAUSE_TRACK_SEC = 180;

export const STORAGE_KEY = "ovr_touch_demo_v1";

export const HOME_ROSTER: Player[] = [
  { no: 1, pos: "MV" },
  { no: 30, pos: "MV" },
  { no: 4, pos: "VB" },
  { no: 7, pos: "HB" },
  { no: 11, pos: "C" },
  { no: 15, pos: "VF" },
  { no: 19, pos: "HF" },
  { no: 6, pos: "VB" },
  { no: 8, pos: "HB" },
  { no: 14, pos: "VF" },
  { no: 21, pos: "C" },
  { no: 24, pos: "HF" },
  { no: 5, pos: "VB" },
  { no: 12, pos: "HB" },
  { no: 17, pos: "VF" },
  { no: 22, pos: "C" },
  { no: 27, pos: "HF" },
  { no: 2, pos: "VB" },
  { no: 9, pos: "HB" },
  { no: 16, pos: "VF" },
  { no: 20, pos: "C" },
  { no: 29, pos: "HF" },
];

export const AWAY_ROSTER: Player[] = [
  { no: 35, pos: "MV" },
  { no: 40, pos: "MV" },
  { no: 3, pos: "VB" },
  { no: 5, pos: "HB" },
  { no: 10, pos: "C" },
  { no: 13, pos: "VF" },
  { no: 18, pos: "HF" },
  { no: 6, pos: "VB" },
  { no: 8, pos: "HB" },
  { no: 12, pos: "VF" },
  { no: 16, pos: "C" },
  { no: 23, pos: "HF" },
  { no: 2, pos: "VB" },
  { no: 9, pos: "HB" },
  { no: 14, pos: "VF" },
  { no: 21, pos: "C" },
  { no: 25, pos: "HF" },
  { no: 7, pos: "VB" },
  { no: 11, pos: "HB" },
  { no: 19, pos: "VF" },
  { no: 22, pos: "C" },
  { no: 28, pos: "HF" },
];

export const SLOT_LABELS = ["VB", "HB", "VF", "C", "HF"];

export const OFFENCES = [
  "Hakning",
  "Slashing",
  "Tripping",
  "Roughing",
  "Interference",
  "Too many men",
  "Boarding",
  "High sticking",
];

export const DEFAULT_OFFICIALS = ["Domare 1", "Domare 2", "Linjedomare 1", "Linjedomare 2"];

export function makeInitialState(): DemoState {
  return {
    schemaversion: SCHEMA_VERSION,
    period: "P1",
    clockSec: 20 * 60,
    homeLineup: {
      goalie: 1,
      lines: [
        [4, 7, 15, 11, 19],
        [6, 8, 14, 21, 24],
        [5, 12, 17, 22, 27],
        [2, 9, 16, 20, 29],
      ],
    },
    awayLineup: {
      goalie: 35,
      lines: [
        [3, 5, 13, 10, 18],
        [6, 8, 12, 16, 23],
        [2, 9, 14, 21, 25],
        [7, 11, 19, 22, 28],
      ],
    },
    homeLocked: true,
    awayLocked: true,
    homeGoalie: 1,
    awayGoalie: 35,
    events: [],
    activePenalties: [],
    offlineSim: false,
    lastSyncText: "Ej skickad ännu (demo)",
    clockMode: "down",
    role: null,
    homeDefendsP1: "sekretariat",
    sidesOk: false,
    otHomeDefends: null,
    otSkaters: 3,
    clockInput: "simulated",
    speakerAckedIds: [],
    boxTeam: null,
  };
}
