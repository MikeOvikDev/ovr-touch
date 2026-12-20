import { SCHEMA_VERSION } from "./schema";
import type { ActivePenalty, MatchEvent, PeriodKey, SideKey, TeamKey } from "./matchLogic";
import type { DemoState, LineupSlots, MusicState, PauseState } from "./types";

/**
 * Strikt läsning av sparat matchläge för migrering och IndexedDB.
 * Till skillnad från uppcastern fylls saknade fält inte i och ogiltiga
 * händelser filtreras inte bort. Anroparen ska lägga originalet i karantän.
 *
 * Kända äldre alias (`time`, `player`, `schemaVersion`) får byta namn.
 * Det är samma data, inte en tyst ifyllnad.
 */

const EVENT_TYPES = new Set(["goal", "penalty", "shot", "timeout", "goalie", "clock", "pause"]);
const PERIODS = new Set(["P1", "P2", "P3", "OT"]);
const TEAMS = new Set(["home", "away"]);
const SIDES = new Set(["sekretariat", "bortre"]);
const ROLES = new Set(["tidtagare", "ovr", "speaker", "boxSekretariat", "boxBortre"]);

export type ValidateResult = { ok: true; state: DemoState } | { ok: false; reason: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function fail(reason: string): ValidateResult {
  return { ok: false, reason };
}

function asTeam(value: unknown): TeamKey | null {
  return typeof value === "string" && TEAMS.has(value) ? (value as TeamKey) : null;
}

function asPeriod(value: unknown): PeriodKey | null {
  return typeof value === "string" && PERIODS.has(value) ? (value as PeriodKey) : null;
}

function asSide(value: unknown): SideKey | null {
  return typeof value === "string" && SIDES.has(value) ? (value as SideKey) : null;
}

function readSchemaVersion(raw: Record<string, unknown>): number | null {
  if (raw.schemaversion === undefined && raw.schemaVersion === undefined) return 0;
  if (typeof raw.schemaversion === "number") return raw.schemaversion;
  if (typeof raw.schemaVersion === "number") return raw.schemaVersion;
  return null;
}

function validatePenalty(raw: unknown, path: string): ActivePenalty | string {
  if (!isRecord(raw)) return path + " är inte ett objekt";
  const team = asTeam(raw.team);
  if (!team) return path + " saknar giltigt lag";
  if (typeof raw.id !== "string" || raw.id.length === 0) return path + " saknar id";
  if (typeof raw.eventId !== "string" || raw.eventId.length === 0) return path + " saknar eventId";
  if (typeof raw.playerNo !== "number") return path + " saknar playerNo";
  if (typeof raw.minutes !== "number") return path + " saknar minutes";
  if (typeof raw.remainingSec !== "number") return path + " saknar remainingSec";
  if (typeof raw.countsShorthanded !== "boolean") return path + " saknar countsShorthanded";
  if (typeof raw.offence !== "string") return path + " saknar offence";
  return {
    id: raw.id,
    eventId: raw.eventId,
    team,
    playerNo: raw.playerNo,
    minutes: raw.minutes,
    offence: raw.offence,
    remainingSec: raw.remainingSec,
    countsShorthanded: raw.countsShorthanded,
  };
}

function validateEvent(raw: unknown, index: number): MatchEvent | string {
  const path = "events[" + index + "]";
  if (!isRecord(raw)) return path + " är inte ett objekt";
  const version = readSchemaVersion(raw);
  if (version === null) return path + " har ogiltig schemaversion";
  if (version > SCHEMA_VERSION) return path + " har högre schemaversion än klienten förstår";

  if (typeof raw.id !== "string" || raw.id.length === 0) return path + " saknar id";
  if (typeof raw.type !== "string" || !EVENT_TYPES.has(raw.type)) return path + " har ogiltig typ";
  const team = asTeam(raw.team);
  if (!team) return path + " saknar giltigt lag";
  const period = asPeriod(raw.period);
  if (!period) return path + " saknar giltig period";

  const timeStr =
    typeof raw.timeStr === "string" ? raw.timeStr : typeof raw.time === "string" ? raw.time : null;
  if (timeStr === null) return path + " saknar tid";
  if (typeof raw.synced !== "boolean") return path + " saknar synced";

  const event: MatchEvent = {
    id: raw.id,
    type: raw.type as MatchEvent["type"],
    team,
    period,
    timeStr,
    synced: raw.synced,
    schemaversion: SCHEMA_VERSION,
  };

  const playerNo =
    typeof raw.playerNo === "number" ? raw.playerNo : typeof raw.player === "number" ? raw.player : undefined;
  if (raw.playerNo !== undefined && typeof raw.playerNo !== "number") return path + " har ogiltigt playerNo";
  if (raw.player !== undefined && typeof raw.player !== "number") return path + " har ogiltigt player";
  if (playerNo !== undefined) event.playerNo = playerNo;

  if (raw.assist1 !== undefined) {
    if (typeof raw.assist1 !== "number" && raw.assist1 !== null) return path + " har ogiltig assist1";
    event.assist1 = raw.assist1;
  }
  if (raw.assist2 !== undefined) {
    if (typeof raw.assist2 !== "number" && raw.assist2 !== null) return path + " har ogiltig assist2";
    event.assist2 = raw.assist2;
  }
  if (raw.gs !== undefined) {
    if (typeof raw.gs !== "string") return path + " har ogiltig gs";
    event.gs = raw.gs;
  }
  if (raw.eng !== undefined) {
    if (typeof raw.eng !== "boolean") return path + " har ogiltig eng";
    event.eng = raw.eng;
  }
  if (raw.plusLine !== undefined) {
    if (typeof raw.plusLine !== "number") return path + " har ogiltig plusLine";
    event.plusLine = raw.plusLine;
  }
  if (raw.minusLine !== undefined) {
    if (typeof raw.minusLine !== "number") return path + " har ogiltig minusLine";
    event.minusLine = raw.minusLine;
  }
  if (raw.minutes !== undefined) {
    if (typeof raw.minutes !== "number") return path + " har ogiltiga minutes";
    event.minutes = raw.minutes;
  }
  if (raw.offence !== undefined) {
    if (typeof raw.offence !== "string") return path + " har ogiltig offence";
    event.offence = raw.offence;
  }
  if (raw.fromSec !== undefined) {
    if (typeof raw.fromSec !== "number") return path + " har ogiltig fromSec";
    event.fromSec = raw.fromSec;
  }
  if (raw.toSec !== undefined) {
    if (typeof raw.toSec !== "number") return path + " har ogiltig toSec";
    event.toSec = raw.toSec;
  }
  if (raw.prevGoalie !== undefined) {
    if (typeof raw.prevGoalie !== "number") return path + " har ogiltig prevGoalie";
    event.prevGoalie = raw.prevGoalie;
  }
  if (raw.note !== undefined) {
    if (typeof raw.note !== "string") return path + " har ogiltig note";
    event.note = raw.note;
  }
  if (raw.side !== undefined) {
    const side = asSide(raw.side);
    if (!side) return path + " har ogiltig side";
    event.side = side;
  }
  if (raw.penSnapshot !== undefined) {
    if (!Array.isArray(raw.penSnapshot)) return path + " har ogiltig penSnapshot";
    const snapshot: ActivePenalty[] = [];
    for (let i = 0; i < raw.penSnapshot.length; i++) {
      const penalty = validatePenalty(raw.penSnapshot[i], path + ".penSnapshot[" + i + "]");
      if (typeof penalty === "string") return penalty;
      snapshot.push(penalty);
    }
    event.penSnapshot = snapshot;
  }
  return event;
}

function validateLineup(raw: unknown, path: string): LineupSlots | string {
  if (!isRecord(raw) || !Array.isArray(raw.lines)) return path + " saknar giltig laguppställning";
  if (raw.goalie !== null && typeof raw.goalie !== "number") return path + " har ogiltig målvakt";
  const lines: (number | null)[][] = [];
  for (let i = 0; i < raw.lines.length; i++) {
    const row = raw.lines[i];
    if (!Array.isArray(row)) return path + ".lines[" + i + "] är inte en lista";
    const cells: (number | null)[] = [];
    for (let j = 0; j < row.length; j++) {
      const cell = row[j];
      if (cell !== null && typeof cell !== "number") return path + ".lines[" + i + "][" + j + "] är ogiltig";
      cells.push(cell);
    }
    lines.push(cells);
  }
  return { goalie: raw.goalie, lines };
}

function validateMusic(raw: unknown): MusicState | string {
  if (!isRecord(raw) || typeof raw.auto !== "boolean" || !isRecord(raw.map)) return "music är ogiltig";
  const map = raw.map;
  const keys = ["paus", "periodslut", "timeout", "malHemma", "malBorta", "utvisning"] as const;
  const parsed: MusicState["map"] = {
    paus: 0,
    periodslut: 0,
    timeout: 0,
    malHemma: 0,
    malBorta: 0,
    utvisning: 0,
  };
  for (const key of keys) {
    if (typeof map[key] !== "number") return "music.map." + key + " saknas";
    parsed[key] = map[key];
  }
  if (raw.playing !== null && typeof raw.playing !== "number") return "music.playing är ogiltig";
  const music: MusicState = { auto: raw.auto, playing: raw.playing, map: parsed };
  if (raw.cueLabel !== undefined) {
    if (typeof raw.cueLabel !== "string") return "music.cueLabel är ogiltig";
    music.cueLabel = raw.cueLabel;
  }
  return music;
}

function validatePause(raw: unknown): PauseState | string {
  if (!isRecord(raw) || typeof raw.active !== "boolean") return "pause är ogiltig";
  if (typeof raw.remaining !== "number") return "pause.remaining saknas";
  if (typeof raw.length !== "number") return "pause.length saknas";
  if (raw.mode !== "random" && raw.mode !== "selected") return "pause.mode är ogiltig";
  if (!Array.isArray(raw.selected) || raw.selected.some((n) => typeof n !== "number")) return "pause.selected är ogiltig";
  if (typeof raw.shuffle !== "boolean") return "pause.shuffle saknas";
  if (!Array.isArray(raw.order) || raw.order.some((n) => typeof n !== "number")) return "pause.order är ogiltig";
  return {
    active: raw.active,
    remaining: raw.remaining,
    length: raw.length,
    mode: raw.mode,
    selected: raw.selected as number[],
    shuffle: raw.shuffle,
    order: raw.order as number[],
  };
}

export function validateStoredState(raw: unknown): ValidateResult {
  if (!isRecord(raw)) return fail("Sparat läge är inte ett objekt");
  const version = readSchemaVersion(raw);
  if (version === null) return fail("Ogiltig schemaversion");
  if (version > SCHEMA_VERSION) return fail("Högre schemaversion än klienten förstår");
  if (typeof raw.clockSec !== "number") return fail("clockSec saknas");
  if (!Array.isArray(raw.events)) return fail("events saknas");
  const period = asPeriod(raw.period);
  if (!period) return fail("period saknas eller är ogiltig");

  const events: MatchEvent[] = [];
  for (let i = 0; i < raw.events.length; i++) {
    const event = validateEvent(raw.events[i], i);
    if (typeof event === "string") return fail(event);
    events.push(event);
  }

  if (!Array.isArray(raw.activePenalties)) return fail("activePenalties saknas");
  const penalties: ActivePenalty[] = [];
  for (let i = 0; i < raw.activePenalties.length; i++) {
    const penalty = validatePenalty(raw.activePenalties[i], "activePenalties[" + i + "]");
    if (typeof penalty === "string") return fail(penalty);
    penalties.push(penalty);
  }

  const homeLineup = validateLineup(raw.homeLineup, "homeLineup");
  if (typeof homeLineup === "string") return fail(homeLineup);
  const awayLineup = validateLineup(raw.awayLineup, "awayLineup");
  if (typeof awayLineup === "string") return fail(awayLineup);
  if (typeof raw.homeLocked !== "boolean") return fail("homeLocked saknas");
  if (typeof raw.awayLocked !== "boolean") return fail("awayLocked saknas");
  if (typeof raw.homeGoalie !== "number") return fail("homeGoalie saknas");
  if (typeof raw.awayGoalie !== "number") return fail("awayGoalie saknas");
  if (typeof raw.offlineSim !== "boolean") return fail("offlineSim saknas");
  if (typeof raw.lastSyncText !== "string") return fail("lastSyncText saknas");

  const state: DemoState = {
    schemaversion: SCHEMA_VERSION,
    period,
    clockSec: raw.clockSec,
    homeLineup,
    awayLineup,
    homeLocked: raw.homeLocked,
    awayLocked: raw.awayLocked,
    homeGoalie: raw.homeGoalie,
    awayGoalie: raw.awayGoalie,
    events,
    activePenalties: penalties,
    offlineSim: raw.offlineSim,
    lastSyncText: raw.lastSyncText,
  };

  if (raw.clockMode !== undefined) {
    if (raw.clockMode !== "up" && raw.clockMode !== "down") return fail("clockMode är ogiltig");
    state.clockMode = raw.clockMode;
  }
  if (raw.homeDefendsP1 !== undefined) {
    const side = asSide(raw.homeDefendsP1);
    if (!side) return fail("homeDefendsP1 är ogiltig");
    state.homeDefendsP1 = side;
  }
  if (raw.otHomeDefends !== undefined) {
    if (raw.otHomeDefends !== null) {
      const side = asSide(raw.otHomeDefends);
      if (!side) return fail("otHomeDefends är ogiltig");
      state.otHomeDefends = side;
    } else {
      state.otHomeDefends = null;
    }
  }
  if (raw.sidesOk !== undefined) {
    if (typeof raw.sidesOk !== "boolean") return fail("sidesOk är ogiltig");
    state.sidesOk = raw.sidesOk;
  }
  if (raw.role !== undefined) {
    if (raw.role !== null && (typeof raw.role !== "string" || !ROLES.has(raw.role))) return fail("role är ogiltig");
    state.role = raw.role as DemoState["role"];
  }
  if (raw.music !== undefined) {
    const music = validateMusic(raw.music);
    if (typeof music === "string") return fail(music);
    state.music = music;
  }
  if (raw.pause !== undefined) {
    const pause = validatePause(raw.pause);
    if (typeof pause === "string") return fail(pause);
    state.pause = pause;
  }
  if (raw.periodLen !== undefined) {
    if (typeof raw.periodLen !== "number") return fail("periodLen är ogiltig");
    state.periodLen = raw.periodLen;
  }
  if (raw.otLen !== undefined) {
    if (typeof raw.otLen !== "number") return fail("otLen är ogiltig");
    state.otLen = raw.otLen;
  }
  if (raw.numPeriods !== undefined) {
    if (raw.numPeriods !== 2 && raw.numPeriods !== 3) return fail("numPeriods är ogiltig");
    state.numPeriods = raw.numPeriods;
  }
  if (raw.phase !== undefined) {
    if (raw.phase !== "prep" && raw.phase !== "match" && raw.phase !== "end") return fail("phase är ogiltig");
    state.phase = raw.phase;
  }
  if (raw.settingsOk !== undefined) {
    if (typeof raw.settingsOk !== "boolean") return fail("settingsOk är ogiltig");
    state.settingsOk = raw.settingsOk;
  }
  if (raw.officialsOk !== undefined) {
    if (typeof raw.officialsOk !== "boolean") return fail("officialsOk är ogiltig");
    state.officialsOk = raw.officialsOk;
  }
  if (raw.officials !== undefined) {
    if (!Array.isArray(raw.officials) || raw.officials.some((item) => typeof item !== "string")) {
      return fail("officials är ogiltig");
    }
    state.officials = raw.officials as string[];
  }
  if (raw.approve !== undefined) {
    if (!isRecord(raw.approve) || typeof raw.approve.home !== "boolean" || typeof raw.approve.away !== "boolean") {
      return fail("approve är ogiltig");
    }
    state.approve = { home: raw.approve.home, away: raw.approve.away };
  }
  if (raw.signedAt !== undefined) {
    if (typeof raw.signedAt !== "string") return fail("signedAt är ogiltig");
    state.signedAt = raw.signedAt;
  }
  return { ok: true, state };
}

/** Jämför verifierad återläsning med det som skulle migreras. */
export function migratedStateMatches(expected: DemoState, raw: unknown): boolean {
  const parsed = validateStoredState(raw);
  if (!parsed.ok) return false;
  const actual = parsed.state;
  if (actual.period !== expected.period || actual.clockSec !== expected.clockSec) return false;
  if (actual.events.length !== expected.events.length) return false;
  for (let i = 0; i < expected.events.length; i++) {
    if (actual.events[i]?.id !== expected.events[i]?.id) return false;
    if (actual.events[i]?.type !== expected.events[i]?.type) return false;
  }
  return actual.homeGoalie === expected.homeGoalie && actual.awayGoalie === expected.awayGoalie;
}
