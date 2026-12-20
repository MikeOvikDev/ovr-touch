import type { ActivePenalty, MatchEvent, PeriodKey, RoleKey, SideKey } from "./matchLogic";

export type TabKey = "intro" | "match" | "lineup" | "log" | "speaker" | "music" | "box";
export type Position = "MV" | "VB" | "HB" | "C" | "VF" | "HF";
export type CueKey = "paus" | "periodslut" | "timeout" | "malHemma" | "malBorta" | "utvisning";

export interface Player {
  no: number;
  pos: Position;
}

export interface LineupSlots {
  goalie: number | null;
  lines: (number | null)[][];
}

export interface MusicState {
  auto: boolean;
  playing: number | null;
  map: Record<CueKey, number>;
  cueLabel?: string;
}

export interface PauseState {
  active: boolean;
  remaining: number;
  length: number;
  mode: "random" | "selected";
  selected: number[];
  shuffle: boolean;
  order: number[];
}

export interface DemoState {
  schemaversion: number;
  period: PeriodKey;
  clockSec: number;
  homeLineup: LineupSlots;
  awayLineup: LineupSlots;
  homeLocked: boolean;
  awayLocked: boolean;
  homeGoalie: number;
  awayGoalie: number;
  events: MatchEvent[];
  activePenalties: ActivePenalty[];
  offlineSim: boolean;
  lastSyncText: string;
  clockMode?: "down" | "up";
  music?: MusicState;
  pause?: PauseState;
  periodLen?: number;
  otLen?: number;
  numPeriods?: 2 | 3;
  phase?: "prep" | "match" | "end";
  settingsOk?: boolean;
  officialsOk?: boolean;
  officials?: string[];
  approve?: { home: boolean; away: boolean };
  signedAt?: string;
  role?: RoleKey | null;
  homeDefendsP1?: SideKey;
  sidesOk?: boolean;
  otHomeDefends?: SideKey | null;
}
