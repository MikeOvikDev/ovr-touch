import type { ActivePenalty, MatchEvent, PeriodKey, SideKey, TeamKey } from "./matchLogic";
import type { DemoState, LineupSlots, MusicState, PauseState } from "./types";

/** Aktuell schemaversion för matchläge och händelser. */
export const SCHEMA_VERSION = 1;

const EVENT_TYPES = new Set(["goal", "penalty", "shot", "timeout", "goalie", "clock", "pause"]);
const PERIODS = new Set(["P1", "P2", "P3", "OT"]);
const TEAMS = new Set(["home", "away"]);
const SIDES = new Set(["sekretariat", "bortre"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asTeam(value: unknown): TeamKey | null {
  return typeof value === "string" && TEAMS.has(value) ? (value as TeamKey) : null;
}

function asPeriod(value: unknown): PeriodKey | null {
  return typeof value === "string" && PERIODS.has(value) ? (value as PeriodKey) : null;
}

function asSide(value: unknown): SideKey | undefined {
  return typeof value === "string" && SIDES.has(value) ? (value as SideKey) : undefined;
}

function readSchemaVersion(raw: Record<string, unknown>): number {
  if (typeof raw.schemaversion === "number") return raw.schemaversion;
  if (typeof raw.schemaVersion === "number") return raw.schemaVersion;
  return 0;
}

function upcastPenalty(raw: unknown): ActivePenalty | null {
  if (!isRecord(raw)) return null;
  const team = asTeam(raw.team);
  if (!team || typeof raw.id !== "string" || typeof raw.eventId !== "string") return null;
  if (typeof raw.playerNo !== "number" || typeof raw.minutes !== "number") return null;
  if (typeof raw.remainingSec !== "number" || typeof raw.countsShorthanded !== "boolean") return null;
  return {
    id: raw.id,
    eventId: raw.eventId,
    team,
    playerNo: raw.playerNo,
    minutes: raw.minutes,
    offence: typeof raw.offence === "string" ? raw.offence : "förseelse",
    remainingSec: raw.remainingSec,
    countsShorthanded: raw.countsShorthanded,
  };
}

/**
 * Läser en händelse i aktuellt eller äldre format.
 * Version 0 är prototypens oschemaade objekt, ibland med fälten `time` eller `player`.
 */
export function upcastEvent(raw: unknown): MatchEvent | null {
  if (!isRecord(raw)) return null;
  const version = readSchemaVersion(raw);
  if (version > SCHEMA_VERSION) return null;

  const type = typeof raw.type === "string" && EVENT_TYPES.has(raw.type) ? (raw.type as MatchEvent["type"]) : null;
  const team = asTeam(raw.team) ?? "home";
  const period = asPeriod(raw.period);
  const id = typeof raw.id === "string" ? raw.id : null;
  if (!type || !period || !id) return null;

  const timeStr =
    typeof raw.timeStr === "string"
      ? raw.timeStr
      : typeof raw.time === "string"
        ? raw.time
        : "00:00";
  const playerNo =
    typeof raw.playerNo === "number"
      ? raw.playerNo
      : typeof raw.player === "number"
        ? raw.player
        : undefined;

  const event: MatchEvent = {
    id,
    type,
    team,
    period,
    timeStr,
    synced: typeof raw.synced === "boolean" ? raw.synced : true,
    schemaversion: SCHEMA_VERSION,
  };

  if (playerNo !== undefined) event.playerNo = playerNo;
  if (typeof raw.assist1 === "number" || raw.assist1 === null) event.assist1 = raw.assist1;
  if (typeof raw.assist2 === "number" || raw.assist2 === null) event.assist2 = raw.assist2;
  if (typeof raw.gs === "string") event.gs = raw.gs;
  if (typeof raw.eng === "boolean") event.eng = raw.eng;
  if (typeof raw.plusLine === "number") event.plusLine = raw.plusLine;
  if (typeof raw.minusLine === "number") event.minusLine = raw.minusLine;
  if (typeof raw.minutes === "number") event.minutes = raw.minutes;
  if (typeof raw.offence === "string") event.offence = raw.offence;
  if (typeof raw.fromSec === "number") event.fromSec = raw.fromSec;
  if (typeof raw.toSec === "number") event.toSec = raw.toSec;
  if (typeof raw.prevGoalie === "number") event.prevGoalie = raw.prevGoalie;
  if (typeof raw.note === "string") event.note = raw.note;
  const side = asSide(raw.side);
  if (side) event.side = side;
  if (Array.isArray(raw.penSnapshot)) {
    event.penSnapshot = raw.penSnapshot.map(upcastPenalty).filter((p): p is ActivePenalty => p !== null);
  }
  return event;
}

export function upcastEvents(raw: unknown): MatchEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(upcastEvent).filter((ev): ev is MatchEvent => ev !== null);
}

function upcastLineup(raw: unknown, fallback: LineupSlots): LineupSlots {
  if (!isRecord(raw) || !Array.isArray(raw.lines)) return fallback;
  const goalie = typeof raw.goalie === "number" || raw.goalie === null ? raw.goalie : fallback.goalie;
  const lines = raw.lines.map((row) =>
    Array.isArray(row) ? row.map((cell) => (typeof cell === "number" || cell === null ? cell : null)) : [null, null, null, null, null]
  );
  return { goalie, lines };
}

function upcastMusic(raw: unknown): MusicState | undefined {
  if (!isRecord(raw) || typeof raw.auto !== "boolean" || !isRecord(raw.map)) return undefined;
  const map = raw.map;
  return {
    auto: raw.auto,
    playing: typeof raw.playing === "number" || raw.playing === null ? raw.playing : null,
    map: {
      paus: typeof map.paus === "number" ? map.paus : 1,
      periodslut: typeof map.periodslut === "number" ? map.periodslut : 2,
      timeout: typeof map.timeout === "number" ? map.timeout : 3,
      malHemma: typeof map.malHemma === "number" ? map.malHemma : 4,
      malBorta: typeof map.malBorta === "number" ? map.malBorta : 5,
      utvisning: typeof map.utvisning === "number" ? map.utvisning : 6,
    },
    cueLabel: typeof raw.cueLabel === "string" ? raw.cueLabel : undefined,
  };
}

function upcastPause(raw: unknown): PauseState | undefined {
  if (!isRecord(raw) || typeof raw.active !== "boolean") return undefined;
  return {
    active: raw.active,
    remaining: typeof raw.remaining === "number" ? raw.remaining : 900,
    length: typeof raw.length === "number" ? raw.length : 900,
    mode: raw.mode === "selected" ? "selected" : "random",
    selected: Array.isArray(raw.selected) ? raw.selected.filter((n): n is number => typeof n === "number") : [1, 7],
    shuffle: raw.shuffle === true,
    order: Array.isArray(raw.order) ? raw.order.filter((n): n is number => typeof n === "number") : [],
  };
}

/**
 * Läser sparat matchläge. Äldre demo-state utan schemaversion får version 1
 * och samma standardvärden som prototypens `loadState`.
 */
export function upcastState(raw: unknown, fallback: DemoState): DemoState | null {
  if (!isRecord(raw)) return null;
  const version = readSchemaVersion(raw);
  if (version > SCHEMA_VERSION) return null;
  if (typeof raw.clockSec !== "number" || !Array.isArray(raw.events)) return null;

  const period = asPeriod(raw.period) ?? fallback.period;
  const events = upcastEvents(raw.events);
  const penalties = Array.isArray(raw.activePenalties)
    ? raw.activePenalties.map(upcastPenalty).filter((p): p is ActivePenalty => p !== null)
    : [];

  const state: DemoState = {
    ...fallback,
    schemaversion: SCHEMA_VERSION,
    period,
    clockSec: raw.clockSec,
    homeLineup: upcastLineup(raw.homeLineup, fallback.homeLineup),
    awayLineup: upcastLineup(raw.awayLineup, fallback.awayLineup),
    homeLocked: typeof raw.homeLocked === "boolean" ? raw.homeLocked : fallback.homeLocked,
    awayLocked: typeof raw.awayLocked === "boolean" ? raw.awayLocked : fallback.awayLocked,
    homeGoalie: typeof raw.homeGoalie === "number" ? raw.homeGoalie : fallback.homeGoalie,
    awayGoalie: typeof raw.awayGoalie === "number" ? raw.awayGoalie : fallback.awayGoalie,
    events,
    activePenalties: penalties,
    offlineSim: typeof raw.offlineSim === "boolean" ? raw.offlineSim : fallback.offlineSim,
    lastSyncText: typeof raw.lastSyncText === "string" ? raw.lastSyncText : fallback.lastSyncText,
    clockMode: raw.clockMode === "up" ? "up" : "down",
    homeDefendsP1: asSide(raw.homeDefendsP1) ?? "sekretariat",
    otHomeDefends: asSide(raw.otHomeDefends) ?? null,
    sidesOk: raw.sidesOk === true,
    role:
      raw.role === "tidtagare" ||
      raw.role === "ovr" ||
      raw.role === "speaker" ||
      raw.role === "boxSekretariat" ||
      raw.role === "boxBortre"
        ? raw.role
        : null,
  };

  const music = upcastMusic(raw.music);
  if (music) state.music = music;
  const pause = upcastPause(raw.pause);
  if (pause) state.pause = pause;
  if (typeof raw.periodLen === "number") state.periodLen = raw.periodLen;
  if (typeof raw.otLen === "number") state.otLen = raw.otLen;
  if (raw.numPeriods === 2 || raw.numPeriods === 3) state.numPeriods = raw.numPeriods;
  if (raw.phase === "prep" || raw.phase === "match" || raw.phase === "end") state.phase = raw.phase;
  if (typeof raw.settingsOk === "boolean") state.settingsOk = raw.settingsOk;
  if (typeof raw.officialsOk === "boolean") state.officialsOk = raw.officialsOk;
  if (Array.isArray(raw.officials)) {
    state.officials = raw.officials.filter((item): item is string => typeof item === "string");
  }
  if (isRecord(raw.approve)) {
    state.approve = { home: raw.approve.home === true, away: raw.approve.away === true };
  }
  if (typeof raw.signedAt === "string") state.signedAt = raw.signedAt;
  return state;
}
