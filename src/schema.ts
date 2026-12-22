import type { ActivePenalty, MatchEvent, PeriodKey, SideKey, TeamKey } from "./matchLogic";
import type { DemoState, LineupSlots, MusicState, PauseState } from "./types";

/** Aktuell schemaversion för matchläge och händelser. */
export const SCHEMA_VERSION = 2;

const EVENT_TYPES = new Set(["goal", "penalty", "shot", "timeout", "goalie", "clock", "pause"]);
const PERIODS = new Set(["P1", "P2", "P3", "OT"]);
const TEAMS = new Set(["home", "away"]);
const SIDES = new Set(["sekretariat", "bortre"]);
const ROLES = new Set(["tidtagare", "ovr", "speaker", "boxSekretariat", "boxBortre"]);
const CLOCK_KINDS = new Set(["start", "stop", "tick", "adjust", "signal_lost", "signal_restored", "correct"]);
const CLOCK_SOURCES = new Set(["manuell", "simulerad"]);

export interface QuarantineItem {
  path: string;
  reason: string;
  raw: unknown;
}

export type UpcastResult<T> =
  | { ok: true; value: T }
  | { ok: false; reason: string; quarantine: QuarantineItem[] };

function fail<T>(reason: string, raw: unknown, path = ""): UpcastResult<T> {
  return { ok: false, reason, quarantine: [{ path, reason, raw }] };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** Saknad version räknas som 0. Annars krävs ett heltal mellan 0 och SCHEMA_VERSION. */
export function readSchemaVersion(raw: Record<string, unknown>): UpcastResult<number> {
  const value = raw.schemaversion !== undefined ? raw.schemaversion : raw.schemaVersion;
  if (value === undefined) return { ok: true, value: 0 };
  if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > SCHEMA_VERSION) {
    return fail("Ogiltig schemaversion", value, "schemaversion");
  }
  return { ok: true, value };
}

function validateEvent(event: MatchEvent): string | null {
  if (!event.id || !event.type || !event.team || !event.period || typeof event.timeStr !== "string" || event.timeStr === "") {
    return "Händelsen saknar kärnfält";
  }
  if (typeof event.synced !== "boolean") return "Händelsen saknar synced";
  if (event.type === "penalty") {
    if (!isFiniteNumber(event.minutes) || event.minutes <= 0) return "Utvisning saknar giltiga minuter";
    if (typeof event.offence !== "string" || event.offence === "") return "Utvisning saknar förseelse";
  }
  if (event.type === "goal" && event.playerNo !== undefined && !isFiniteNumber(event.playerNo)) {
    return "Mål har ogiltigt spelarnummer";
  }
  if (event.type === "clock") {
    if (!isFiniteNumber(event.fromSec) || !isFiniteNumber(event.toSec)) return "Klockhändelse saknar från- eller tilltid";
    if (event.clockKind === "correct") {
      if (typeof event.correctsEventId !== "string" || event.correctsEventId === "") {
        return "Klockkorrigering saknar correctsEventId";
      }
      if (!event.actorRole || !ROLES.has(event.actorRole)) return "Klockkorrigering saknar giltig actorRole";
      if (typeof event.recordedAt !== "string" || event.recordedAt === "") return "Klockkorrigering saknar recordedAt";
    }
    if (event.reason !== undefined && (event.reason !== "recovery" || event.clockKind !== "stop")) {
      return "Klockhändelse har ogiltig återställningsmarkering";
    }
  }
  return null;
}

function upcastPenalty(raw: unknown, path: string, version: number): UpcastResult<ActivePenalty> {
  if (!isRecord(raw)) return fail("Utvisningen är inte ett objekt", raw, path);
  const team = asTeam(raw.team);
  if (!team) return fail("Utvisningen saknar giltigt lag", raw, path + ".team");
  if (typeof raw.id !== "string" || typeof raw.eventId !== "string") {
    return fail("Utvisningen saknar id", raw, path);
  }
  if (!isFiniteNumber(raw.playerNo) || !isFiniteNumber(raw.minutes) || !isFiniteNumber(raw.remainingSec)) {
    return fail("Utvisningen har ogiltiga tal", raw, path);
  }
  if (typeof raw.countsShorthanded !== "boolean") return fail("Utvisningen saknar countsShorthanded", raw, path);
  if (typeof raw.offence !== "string" || raw.offence === "") return fail("Utvisningen saknar förseelse", raw, path);

  const penalty: ActivePenalty = {
    id: raw.id,
    eventId: raw.eventId,
    team,
    playerNo: raw.playerNo,
    minutes: raw.minutes,
    offence: raw.offence,
    remainingSec: raw.remainingSec,
    countsShorthanded: raw.countsShorthanded,
  };

  if (version >= 2) {
    if (typeof raw.serving !== "boolean") return fail("Utvisningen saknar serving", raw, path + ".serving");
    penalty.serving = raw.serving;
  } else if (raw.serving !== undefined) {
    if (typeof raw.serving !== "boolean") return fail("Utvisningen har ogiltig serving", raw, path + ".serving");
    penalty.serving = raw.serving;
  }

  if (raw.assessedSeq !== undefined) {
    if (!isFiniteNumber(raw.assessedSeq)) return fail("Utvisningen har ogiltig assessedSeq", raw, path + ".assessedSeq");
    penalty.assessedSeq = raw.assessedSeq;
  }
  return { ok: true, value: penalty };
}

/**
 * Läser en händelse i aktuellt eller äldre format.
 * Version 0 är prototypens oschemaade objekt, ibland med fälten `time` eller `player`.
 * Saknade kärnfält fylls inte i.
 */
export function upcastEvent(raw: unknown, path = "event"): UpcastResult<MatchEvent> {
  if (!isRecord(raw)) return fail("Händelsen är inte ett objekt", raw, path);
  const version = readSchemaVersion(raw);
  if (!version.ok) return fail(version.reason, raw, path + ".schemaversion");

  const type = typeof raw.type === "string" && EVENT_TYPES.has(raw.type) ? (raw.type as MatchEvent["type"]) : null;
  const team = asTeam(raw.team);
  const period = asPeriod(raw.period);
  const id = typeof raw.id === "string" && raw.id !== "" ? raw.id : null;
  const timeStr =
    typeof raw.timeStr === "string" && raw.timeStr !== ""
      ? raw.timeStr
      : typeof raw.time === "string" && raw.time !== ""
        ? raw.time
        : null;
  if (!type) return fail("Händelsen saknar giltig typ", raw, path + ".type");
  if (!team) return fail("Händelsen saknar giltigt lag", raw, path + ".team");
  if (!period) return fail("Händelsen saknar giltig period", raw, path + ".period");
  if (!id) return fail("Händelsen saknar id", raw, path + ".id");
  if (!timeStr) return fail("Händelsen saknar tid", raw, path + ".timeStr");
  if (typeof raw.synced !== "boolean") return fail("Händelsen saknar synced", raw, path + ".synced");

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
    synced: raw.synced,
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
  if (typeof raw.correctsEventId === "string") event.correctsEventId = raw.correctsEventId;
  if (raw.actorRole !== undefined) {
    if (typeof raw.actorRole !== "string" || !ROLES.has(raw.actorRole)) {
      return fail("Händelsen har ogiltig actorRole", raw, path + ".actorRole");
    }
    event.actorRole = raw.actorRole as MatchEvent["actorRole"];
  }
  if (raw.recordedAt !== undefined) {
    if (typeof raw.recordedAt !== "string" || raw.recordedAt === "") {
      return fail("Händelsen har ogiltig recordedAt", raw, path + ".recordedAt");
    }
    event.recordedAt = raw.recordedAt;
  }
  if (raw.side !== undefined) {
    const side = asSide(raw.side);
    if (!side) return fail("Händelsen har ogiltig sida", raw, path + ".side");
    event.side = side;
  }
  if (raw.penSnapshot !== undefined) {
    if (!Array.isArray(raw.penSnapshot)) return fail("penSnapshot är inte en lista", raw, path + ".penSnapshot");
    const snapshot: ActivePenalty[] = [];
    for (let i = 0; i < raw.penSnapshot.length; i++) {
      const penalty = upcastPenalty(raw.penSnapshot[i], path + ".penSnapshot[" + i + "]", version.value);
      if (!penalty.ok) return penalty;
      snapshot.push(penalty.value);
    }
    event.penSnapshot = snapshot;
  }
  if (raw.clockSource !== undefined) {
    if (typeof raw.clockSource !== "string" || !CLOCK_SOURCES.has(raw.clockSource)) {
      return fail("Händelsen har ogiltig klockkälla", raw, path + ".clockSource");
    }
    event.clockSource = raw.clockSource as MatchEvent["clockSource"];
  }
  if (raw.clockKind !== undefined) {
    if (typeof raw.clockKind !== "string" || !CLOCK_KINDS.has(raw.clockKind)) {
      return fail("Händelsen har ogiltig klocktyp", raw, path + ".clockKind");
    }
    event.clockKind = raw.clockKind as MatchEvent["clockKind"];
  }
  if (raw.reason !== undefined) {
    if (raw.reason !== "recovery") return fail("Händelsen har ogiltig återställningsmarkering", raw, path + ".reason");
    event.reason = "recovery";
  }

  const invalid = validateEvent(event);
  if (invalid) return fail(invalid, raw, path);
  return { ok: true, value: event };
}

export function upcastEvents(raw: unknown, path = "events"): UpcastResult<MatchEvent[]> {
  if (!Array.isArray(raw)) return fail("Händelselistan är inte en array", raw, path);
  const events: MatchEvent[] = [];
  const quarantine: QuarantineItem[] = [];
  for (let i = 0; i < raw.length; i++) {
    const result = upcastEvent(raw[i], path + "[" + i + "]");
    if (!result.ok) quarantine.push(...result.quarantine);
    else events.push(result.value);
  }
  if (quarantine.length > 0) {
    return { ok: false, reason: "En eller flera händelser kunde inte läsas", quarantine };
  }
  return { ok: true, value: events };
}

function upcastLineup(raw: unknown, path: string): UpcastResult<LineupSlots> {
  if (!isRecord(raw) || !Array.isArray(raw.lines)) return fail("Laguppställningen saknas eller är ogiltig", raw, path);
  if (!(typeof raw.goalie === "number" || raw.goalie === null)) return fail("Laguppställningen saknar målvakt", raw, path);
  const lines: (number | null)[][] = [];
  for (let i = 0; i < raw.lines.length; i++) {
    const row = raw.lines[i];
    if (!Array.isArray(row)) return fail("En femma är ogiltig", raw, path + ".lines[" + i + "]");
    const cells: (number | null)[] = [];
    for (const cell of row) {
      if (!(typeof cell === "number" || cell === null)) return fail("En plats i femman är ogiltig", raw, path);
      cells.push(cell);
    }
    lines.push(cells);
  }
  return { ok: true, value: { goalie: raw.goalie, lines } };
}

function upcastMusic(raw: unknown): UpcastResult<MusicState | undefined> {
  if (raw === undefined) return { ok: true, value: undefined };
  if (!isRecord(raw) || typeof raw.auto !== "boolean" || !isRecord(raw.map)) {
    return fail("Musikläget är ogiltigt", raw, "music");
  }
  const map = raw.map;
  const keys = ["paus", "periodslut", "timeout", "malHemma", "malBorta", "utvisning"] as const;
  for (const key of keys) {
    if (!isFiniteNumber(map[key])) return fail("Musikkartan är ogiltig", raw, "music.map." + key);
  }
  if (!(typeof raw.playing === "number" || raw.playing === null)) return fail("Musikläget saknar playing", raw, "music.playing");
  return {
    ok: true,
    value: {
      auto: raw.auto,
      playing: raw.playing,
      map: {
        paus: map.paus as number,
        periodslut: map.periodslut as number,
        timeout: map.timeout as number,
        malHemma: map.malHemma as number,
        malBorta: map.malBorta as number,
        utvisning: map.utvisning as number,
      },
      cueLabel: typeof raw.cueLabel === "string" ? raw.cueLabel : undefined,
    },
  };
}

function upcastPause(raw: unknown): UpcastResult<PauseState | undefined> {
  if (raw === undefined) return { ok: true, value: undefined };
  if (!isRecord(raw) || typeof raw.active !== "boolean") return fail("Pausläget är ogiltigt", raw, "pause");
  if (!isFiniteNumber(raw.remaining) || !isFiniteNumber(raw.length)) return fail("Paustiden är ogiltig", raw, "pause");
  if (raw.mode !== "random" && raw.mode !== "selected") return fail("Pausläget har ogiltigt läge", raw, "pause.mode");
  if (!Array.isArray(raw.selected) || !Array.isArray(raw.order)) return fail("Pauslistan är ogiltig", raw, "pause");
  if (typeof raw.shuffle !== "boolean") return fail("Pausläget saknar shuffle", raw, "pause.shuffle");
  return {
    ok: true,
    value: {
      active: raw.active,
      remaining: raw.remaining,
      length: raw.length,
      mode: raw.mode,
      selected: raw.selected.filter((n): n is number => typeof n === "number"),
      shuffle: raw.shuffle,
      order: raw.order.filter((n): n is number => typeof n === "number"),
    },
  };
}

function validateState(state: DemoState): string | null {
  if (!asPeriod(state.period)) return "Matchläget saknar giltig period";
  if (!isFiniteNumber(state.clockSec) || state.clockSec < 0) return "Matchläget har ogiltig klocka";
  if (!Array.isArray(state.events) || !Array.isArray(state.activePenalties)) return "Matchläget saknar händelser";
  return null;
}

/**
 * Explicit migrering från schemaversion 0 eller 1 till 2.
 * Version 1 saknade köflagga, övertidsnumerär och klockkälla.
 * De fälten fanns inte i v1 och sätts bara här, inte tyst i läsningen av v2.
 */
function migratePenaltyList(
  penalties: ActivePenalty[],
  path: string
): UpcastResult<ActivePenalty[]> {
  const next: ActivePenalty[] = [];
  for (let i = 0; i < penalties.length; i++) {
    const penalty = penalties[i];
    if (!penalty) return fail("Utvisningen saknas", penalties, path + "[" + i + "]");
    if (penalty.serving === undefined) {
      next.push({ ...penalty, serving: true });
    } else if (typeof penalty.serving !== "boolean") {
      return fail("Utvisningen har ogiltig serving", penalty, path + "[" + i + "].serving");
    } else {
      next.push({ ...penalty });
    }
  }
  return { ok: true, value: next };
}

export function migrateStateToV2(state: DemoState, sourceVersion: number): UpcastResult<DemoState> {
  if (sourceVersion >= 2) return { ok: true, value: { ...state, schemaversion: SCHEMA_VERSION } };
  const penalties = migratePenaltyList(state.activePenalties, "activePenalties");
  if (!penalties.ok) return penalties;

  const events: MatchEvent[] = [];
  for (let i = 0; i < state.events.length; i++) {
    const event = state.events[i];
    if (!event) return fail("Händelsen saknas", state, "events[" + i + "]");
    if (!event.penSnapshot) {
      events.push(event);
      continue;
    }
    const snapshot = migratePenaltyList(event.penSnapshot, "events[" + i + "].penSnapshot");
    if (!snapshot.ok) return snapshot;
    events.push({ ...event, penSnapshot: snapshot.value });
  }

  return {
    ok: true,
    value: {
      ...state,
      schemaversion: SCHEMA_VERSION,
      events,
      activePenalties: penalties.value,
      otSkaters: state.otSkaters ?? 3,
      clockInput: state.clockInput ?? "simulated",
    },
  };
}

/**
 * Läser sparat matchläge. Version 0 och 1 migreras till version 2 först när läsningen lyckats.
 * Saknade kärnfält och trasiga händelser avvisas och läggs i karantänlistan.
 */
export function upcastState(raw: unknown): UpcastResult<DemoState> {
  if (!isRecord(raw)) return fail("Matchläget är inte ett objekt", raw, "state");
  const version = readSchemaVersion(raw);
  if (!version.ok) return fail(version.reason, raw, "schemaversion");
  if (!isFiniteNumber(raw.clockSec) || raw.clockSec < 0) return fail("Matchläget har ogiltig klocka", raw, "clockSec");
  const period = asPeriod(raw.period);
  if (!period) return fail("Matchläget saknar giltig period", raw, "period");

  const events = upcastEvents(raw.events);
  if (!events.ok) return events;

  if (!Array.isArray(raw.activePenalties)) return fail("Matchläget saknar utvisningslista", raw, "activePenalties");
  const penalties: ActivePenalty[] = [];
  const quarantine: QuarantineItem[] = [];
  for (let i = 0; i < raw.activePenalties.length; i++) {
    const penalty = upcastPenalty(raw.activePenalties[i], "activePenalties[" + i + "]", version.value);
    if (!penalty.ok) quarantine.push(...penalty.quarantine);
    else penalties.push(penalty.value);
  }
  if (quarantine.length > 0) {
    return { ok: false, reason: "En eller flera utvisningar kunde inte läsas", quarantine };
  }

  const homeLineup = upcastLineup(raw.homeLineup, "homeLineup");
  if (!homeLineup.ok) return homeLineup;
  const awayLineup = upcastLineup(raw.awayLineup, "awayLineup");
  if (!awayLineup.ok) return awayLineup;
  if (typeof raw.homeLocked !== "boolean" || typeof raw.awayLocked !== "boolean") {
    return fail("Matchläget saknar låsstatus för laguppställning", raw, "locked");
  }
  if (!isFiniteNumber(raw.homeGoalie) || !isFiniteNumber(raw.awayGoalie)) {
    return fail("Matchläget saknar målvakt", raw, "goalie");
  }
  if (typeof raw.offlineSim !== "boolean") return fail("Matchläget saknar offlineSim", raw, "offlineSim");
  if (typeof raw.lastSyncText !== "string") return fail("Matchläget saknar lastSyncText", raw, "lastSyncText");

  const state: DemoState = {
    schemaversion: version.value,
    period,
    clockSec: raw.clockSec,
    homeLineup: homeLineup.value,
    awayLineup: awayLineup.value,
    homeLocked: raw.homeLocked,
    awayLocked: raw.awayLocked,
    homeGoalie: raw.homeGoalie,
    awayGoalie: raw.awayGoalie,
    events: events.value,
    activePenalties: penalties,
    offlineSim: raw.offlineSim,
    lastSyncText: raw.lastSyncText,
  };

  if (raw.clockMode === undefined) {
    if (version.value >= 2) return fail("Matchläget saknar klockläge", raw, "clockMode");
    state.clockMode = "down";
  } else if (raw.clockMode === "down" || raw.clockMode === "up") state.clockMode = raw.clockMode;
  else return fail("Matchläget har ogiltigt klockläge", raw, "clockMode");

  if (raw.homeDefendsP1 === undefined) {
    if (version.value >= 2) return fail("Matchläget saknar försvarssida", raw, "homeDefendsP1");
    state.homeDefendsP1 = "sekretariat";
  } else {
    const side = asSide(raw.homeDefendsP1);
    if (!side) return fail("Matchläget har ogiltig försvarssida", raw, "homeDefendsP1");
    state.homeDefendsP1 = side;
  }

  if (raw.otHomeDefends === undefined || raw.otHomeDefends === null) state.otHomeDefends = null;
  else {
    const side = asSide(raw.otHomeDefends);
    if (!side) return fail("Matchläget har ogiltig OT-sida", raw, "otHomeDefends");
    state.otHomeDefends = side;
  }

  if (raw.sidesOk === undefined) {
    if (version.value >= 2) return fail("Matchläget saknar sidbekräftelse", raw, "sidesOk");
    state.sidesOk = false;
  } else if (typeof raw.sidesOk === "boolean") state.sidesOk = raw.sidesOk;
  else return fail("Matchläget har ogiltig sidbekräftelse", raw, "sidesOk");

  if (raw.role === undefined || raw.role === null) state.role = null;
  else if (typeof raw.role === "string" && ROLES.has(raw.role)) state.role = raw.role as DemoState["role"];
  else return fail("Matchläget har ogiltig roll", raw, "role");

  const music = upcastMusic(raw.music);
  if (!music.ok) return music;
  if (music.value) state.music = music.value;
  const pause = upcastPause(raw.pause);
  if (!pause.ok) return pause;
  if (pause.value) state.pause = pause.value;

  if (raw.periodLen !== undefined) {
    if (!isFiniteNumber(raw.periodLen) || raw.periodLen <= 0) return fail("Ogiltig periodlängd", raw, "periodLen");
    state.periodLen = raw.periodLen;
  }
  if (raw.otLen !== undefined) {
    if (!isFiniteNumber(raw.otLen) || raw.otLen <= 0) return fail("Ogiltig OT-längd", raw, "otLen");
    state.otLen = raw.otLen;
  }
  if (raw.numPeriods !== undefined) {
    if (raw.numPeriods !== 2 && raw.numPeriods !== 3) return fail("Ogiltigt antal perioder", raw, "numPeriods");
    state.numPeriods = raw.numPeriods;
  }
  if (raw.phase !== undefined) {
    if (raw.phase !== "prep" && raw.phase !== "match" && raw.phase !== "end") return fail("Ogiltig fas", raw, "phase");
    state.phase = raw.phase;
  }
  if (typeof raw.settingsOk === "boolean") state.settingsOk = raw.settingsOk;
  if (typeof raw.officialsOk === "boolean") state.officialsOk = raw.officialsOk;
  if (Array.isArray(raw.officials)) {
    if (!raw.officials.every((item) => typeof item === "string")) return fail("Ogiltig funktionärslista", raw, "officials");
    state.officials = raw.officials;
  }
  if (raw.approve !== undefined) {
    if (!isRecord(raw.approve) || typeof raw.approve.home !== "boolean" || typeof raw.approve.away !== "boolean") {
      return fail("Ogiltigt godkännande", raw, "approve");
    }
    state.approve = { home: raw.approve.home, away: raw.approve.away };
  }
  if (typeof raw.signedAt === "string") state.signedAt = raw.signedAt;
  if (raw.speakerAckedIds !== undefined) {
    if (!Array.isArray(raw.speakerAckedIds) || !raw.speakerAckedIds.every((id) => typeof id === "string")) {
      return fail("Ogiltig lista med kvitterade speakerhändelser", raw, "speakerAckedIds");
    }
    state.speakerAckedIds = raw.speakerAckedIds;
  }
  if (raw.boxTeam !== undefined && raw.boxTeam !== null) {
    const boxTeam = asTeam(raw.boxTeam);
    if (!boxTeam) return fail("Ogiltigt lag för båset", raw, "boxTeam");
    state.boxTeam = boxTeam;
  } else if (raw.boxTeam === null) {
    state.boxTeam = null;
  }

  if (version.value >= 2) {
    if (raw.otSkaters !== 3 && raw.otSkaters !== 4) return fail("Matchläget saknar giltig övertidsnumerär", raw, "otSkaters");
    state.otSkaters = raw.otSkaters;
    if (raw.clockInput !== "simulated" && raw.clockInput !== "manual") {
      return fail("Matchläget saknar giltig klockkälla", raw, "clockInput");
    }
    state.clockInput = raw.clockInput;
  } else {
    if (raw.otSkaters !== undefined) {
      if (raw.otSkaters !== 3 && raw.otSkaters !== 4) return fail("Ogiltig övertidsnumerär", raw, "otSkaters");
      state.otSkaters = raw.otSkaters;
    }
    if (raw.clockInput !== undefined) {
      if (raw.clockInput !== "simulated" && raw.clockInput !== "manual") {
        return fail("Ogiltig klockkälla", raw, "clockInput");
      }
      state.clockInput = raw.clockInput;
    }
  }

  if (raw.hockeyRules !== undefined) {
    if (!isRecord(raw.hockeyRules)) return fail("Ogiltiga hockeyregler", raw, "hockeyRules");
    const rules = raw.hockeyRules;
    if (rules.otSkaters !== undefined && rules.otSkaters !== 3 && rules.otSkaters !== 4) {
      return fail("Ogiltig övertidsnumerär i regler", raw, "hockeyRules.otSkaters");
    }
    if (rules.clockTickLogIntervalSec !== undefined && !isFiniteNumber(rules.clockTickLogIntervalSec)) {
      return fail("Ogiltigt tickintervall", raw, "hockeyRules.clockTickLogIntervalSec");
    }
    if (rules.maxServingPerTeam !== undefined && !isFiniteNumber(rules.maxServingPerTeam)) {
      return fail("Ogiltigt antal samtidiga utvisningar", raw, "hockeyRules.maxServingPerTeam");
    }
    if (rules.ppGoalCancelsMinor !== undefined && typeof rules.ppGoalCancelsMinor !== "boolean") {
      return fail("Ogiltig regel för powerplaymål", raw, "hockeyRules.ppGoalCancelsMinor");
    }
    state.hockeyRules = {
      otSkaters: rules.otSkaters === 4 ? 4 : rules.otSkaters === 3 ? 3 : undefined,
      clockTickLogIntervalSec: typeof rules.clockTickLogIntervalSec === "number" ? rules.clockTickLogIntervalSec : undefined,
      maxServingPerTeam: typeof rules.maxServingPerTeam === "number" ? rules.maxServingPerTeam : undefined,
      ppGoalCancelsMinor: typeof rules.ppGoalCancelsMinor === "boolean" ? rules.ppGoalCancelsMinor : undefined,
    };
  }

  const invalid = validateState(state);
  if (invalid) return fail(invalid, raw, "state");
  return migrateStateToV2(state, version.value);
}
