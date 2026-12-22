import { DEFAULT_MUSIC, DEFAULT_PAUSE, PAUSE_TRACK_SEC, makeInitialState } from "./demoData";
import {
  adjustPenaltiesForClockDelta,
  applyElapsedClock,
  applyPowerPlayGoal,
  canControlClock,
  clockAfterOtLenChange,
  clockAfterPeriodChange,
  clockAfterPeriodLenChange,
  enqueuePenalty,
  hockeyRulesFromState,
  periodLengthsFromState,
  releasePenalty,
  tickMatchClock,
  type ActivePenalty,
  type MatchEvent,
  type PeriodKey,
  type RoleKey,
  type SideKey,
  type TeamKey,
} from "./matchLogic";
import { SCHEMA_VERSION, upcastEvent, upcastState } from "./schema";
import type { CueKey, DemoState, MusicState, PauseState } from "./types";

/**
 * Åtgärder som den delade reducern förstår.
 * Samma funktion ska kunna köras i klienten och i hubben vid omspelning (D5).
 * Tidsstämplar, händelse-id och slumpade spellistor skickas in, så reducern är ren.
 */
export type MatchAction =
  | { type: "reset" }
  | { type: "hydrate"; raw: unknown }
  | { type: "patch"; patch: Partial<DemoState> }
  | { type: "choose_role"; role: RoleKey }
  | { type: "set_music"; patch: Partial<MusicState> }
  | { type: "cue"; cue: CueKey; label: string; track: number }
  | { type: "silence_on_clock_start" }
  | { type: "set_pause"; patch: Partial<PauseState> }
  | { type: "start_pause"; order: number[]; event: MatchEvent }
  | { type: "end_pause"; note: string; event: MatchEvent }
  | { type: "adjust_pause"; delta: number }
  | { type: "pause_tick"; endEvent: MatchEvent }
  | { type: "set_period_len"; seconds: number }
  | { type: "set_ot_len"; seconds: number }
  | { type: "start_match"; event: MatchEvent }
  | { type: "go_to_end"; event: MatchEvent }
  | { type: "sign"; signedAt: string; event: MatchEvent }
  | { type: "clock_tick" }
  | { type: "clock_elapsed"; elapsedSec: number }
  | { type: "clock_set_remaining"; remainingSec: number }
  | { type: "change_period"; period: PeriodKey }
  | { type: "commit_clock"; toSec: number; event: MatchEvent }
  | { type: "confirm_goal"; event: MatchEvent; lastSyncText: string }
  | { type: "confirm_penalty"; event: MatchEvent; penalty: ActivePenalty; lastSyncText: string }
  | { type: "set_ot_skaters"; otSkaters: 3 | 4 }
  | { type: "set_clock_input"; clockInput: "simulated" | "manual" }
  | { type: "add_shot"; event: MatchEvent; lastSyncText: string }
  | { type: "remove_shot"; side: SideKey }
  | { type: "timeout"; event: MatchEvent; lastSyncText: string }
  | { type: "change_goalie"; event: MatchEvent; lastSyncText: string }
  | { type: "undo_last"; correction?: MatchEvent }
  | { type: "clear_penalty"; penId: string }
  | { type: "sync_blocked"; lastSyncText: string }
  | { type: "sync_demo"; lastSyncText: string }
  | { type: "toggle_offline" }
  | { type: "assign_goalie_slot"; team: TeamKey; playerNo: number }
  | { type: "assign_line_slot"; team: TeamKey; lineIdx: number; slotIdx: number; playerNo: number }
  | { type: "toggle_lineup_lock"; team: TeamKey }
  | {
      type: "edit_event";
      id: string;
      timeStr: string;
      playerText: string;
      assist1Text: string;
      assist2Text: string;
      offence: string;
    }
  | { type: "delete_event"; id: string; correction?: MatchEvent }
  | { type: "correct_clock"; targetId: string; event: MatchEvent }
  | { type: "set_clock_mode"; mode: "down" | "up" }
  | { type: "append_event"; event: MatchEvent }
  | { type: "ack_speaker"; eventId: string };

function withVersion(state: DemoState): DemoState {
  return state.schemaversion === SCHEMA_VERSION ? state : { ...state, schemaversion: SCHEMA_VERSION };
}

function stampClock(state: DemoState, event: MatchEvent): MatchEvent {
  if (state.clockInput === "manual") {
    return { ...event, clockSource: "manuell" };
  }
  if (event.clockSource) return event;
  return { ...event, clockSource: "simulerad" };
}

function clockCorrectionRestoresTime(event: MatchEvent): boolean {
  if (event.type !== "clock") return false;
  if (event.clockKind === "adjust" || event.clockKind === "correct") return true;
  return event.clockKind === undefined && event.fromSec !== undefined;
}

function alreadyCorrected(state: DemoState, targetId: string): boolean {
  return state.events.some((event) => event.clockKind === "correct" && event.correctsEventId === targetId);
}

function correctionRoleAllowed(state: DemoState, correction: MatchEvent): boolean {
  if (!correction.actorRole || !canControlClock(correction.actorRole)) return false;
  if (!canControlClock(state.role)) return false;
  return correction.actorRole === state.role;
}

/** Klockhändelse får skrivas bara av tidtagare eller OVR, och bara om actorRole är den valda rollen. */
function clockWriteAllowed(state: DemoState, actorRole: MatchEvent["actorRole"]): boolean {
  if (!canControlClock(state.role)) return false;
  if (!actorRole || actorRole !== state.role) return false;
  return canControlClock(actorRole);
}

function applyClockCorrection(state: DemoState, target: MatchEvent, correction: MatchEvent): DemoState {
  if (!correctionRoleAllowed(state, correction)) return state;
  if (target.clockKind === "correct" || alreadyCorrected(state, target.id)) return state;
  const restore = clockCorrectionRestoresTime(target);
  return withPrepended(
    state,
    {
      ...correction,
      type: "clock",
      clockKind: "correct",
      correctsEventId: target.id,
      fromSec: correction.fromSec ?? state.clockSec,
      toSec: correction.toSec ?? (restore ? (target.fromSec ?? state.clockSec) : state.clockSec),
    },
    {
      clockSec: restore ? (target.fromSec ?? state.clockSec) : state.clockSec,
      activePenalties: restore ? (target.penSnapshot ?? state.activePenalties) : state.activePenalties,
    }
  );
}

function prepend(state: DemoState, event: MatchEvent): MatchEvent[] | null {
  const stamped = stampClock(state, event);
  const upcasted = upcastEvent(stamped);
  if (!upcasted.ok) return null;
  return [{ ...upcasted.value, schemaversion: SCHEMA_VERSION }, ...state.events];
}

function withPrepended(state: DemoState, event: MatchEvent, patch: Partial<DemoState> = {}): DemoState {
  const events = prepend(state, event);
  if (!events) return state;
  return { ...state, ...patch, events };
}

function musicOf(state: DemoState): MusicState {
  return state.music ?? DEFAULT_MUSIC;
}

function pauseOf(state: DemoState): PauseState {
  return state.pause ?? DEFAULT_PAUSE;
}

export function matchReducer(state: DemoState, action: MatchAction): DemoState {
  switch (action.type) {
    case "reset":
      return makeInitialState();
    case "hydrate": {
      const next = upcastState(action.raw);
      return next.ok ? next.value : state;
    }
    case "patch":
      return withVersion({ ...state, ...action.patch });
    case "choose_role":
      return { ...state, role: action.role };
    case "set_music":
      return { ...state, music: { ...musicOf(state), ...action.patch } };
    case "cue": {
      const music = musicOf(state);
      if (!music.auto) return state;
      return { ...state, music: { ...music, playing: action.track, cueLabel: action.label } };
    }
    case "silence_on_clock_start": {
      const music = musicOf(state);
      if (!music.auto) return state;
      return { ...state, music: { ...music, playing: null, cueLabel: "Tystnade vid klockstart" } };
    }
    case "set_pause":
      return { ...state, pause: { ...pauseOf(state), ...action.patch } };
    case "start_pause": {
      const pause = pauseOf(state);
      const music = musicOf(state);
      return withPrepended(state, action.event, {
        pause: { ...pause, active: true, remaining: pause.length, order: action.order },
        music: { ...music, playing: action.order[0] ?? 1, cueLabel: "Pausmusik" },
      });
    }
    case "end_pause": {
      const pause = pauseOf(state);
      if (!pause.active) return state;
      const music = musicOf(state);
      return withPrepended(state, action.event, {
        pause: { ...pause, active: false },
        music: { ...music, playing: null, cueLabel: action.note },
      });
    }
    case "adjust_pause": {
      const pause = pauseOf(state);
      return {
        ...state,
        pause: { ...pause, remaining: Math.max(0, Math.min(5999, pause.remaining + action.delta)) },
      };
    }
    case "pause_tick": {
      const pause = pauseOf(state);
      if (!pause.active) return state;
      const remaining = pause.remaining - 1;
      const music = musicOf(state);
      if (remaining <= 0) {
        return withPrepended(state, action.endEvent, {
          pause: { ...pause, active: false, remaining: 0 },
          music: { ...music, playing: null, cueLabel: "Paus slut" },
        });
      }
      const played = Math.max(0, pause.length - remaining);
      const order = pause.order.length > 0 ? pause.order : [1];
      const switchNow = played > 0 && played % PAUSE_TRACK_SEC === 0;
      return {
        ...state,
        pause: { ...pause, remaining },
        music: switchNow
          ? { ...music, playing: order[Math.floor(played / PAUSE_TRACK_SEC) % order.length] ?? music.playing }
          : music,
      };
    }
    case "set_period_len": {
      const oldLen = state.periodLen ?? 20 * 60;
      return {
        ...state,
        periodLen: action.seconds,
        clockSec: clockAfterPeriodLenChange(state.period, state.clockSec, oldLen, action.seconds),
      };
    }
    case "set_ot_len": {
      const oldLen = state.otLen ?? 5 * 60;
      return {
        ...state,
        otLen: action.seconds,
        clockSec: clockAfterOtLenChange(state.period, state.clockSec, oldLen, action.seconds),
      };
    }
    case "start_match":
      return withPrepended(state, action.event, {
        phase: "match",
        period: "P1",
        clockSec: state.periodLen ?? 20 * 60,
        otHomeDefends: null,
      });
    case "go_to_end":
      return withPrepended(state, action.event, { phase: "end" });
    case "sign":
      return withPrepended(state, action.event, { signedAt: action.signedAt });
    case "clock_tick": {
      const ticked = tickMatchClock(state.clockSec, state.activePenalties, hockeyRulesFromState(state));
      if (ticked.clockSec === state.clockSec) return state;
      return {
        ...state,
        clockSec: ticked.clockSec,
        activePenalties: ticked.activePenalties,
      };
    }
    case "clock_elapsed": {
      const next = applyElapsedClock(
        state.clockSec,
        state.activePenalties,
        action.elapsedSec,
        hockeyRulesFromState(state)
      );
      if (next.clockSec === state.clockSec && next.activePenalties === state.activePenalties) return state;
      return { ...state, clockSec: next.clockSec, activePenalties: next.activePenalties };
    }
    case "clock_set_remaining": {
      const lengths = periodLengthsFromState(state);
      const maxSec = state.period === "OT" ? lengths.otLen : lengths.periodLen;
      const to = Math.max(0, Math.min(maxSec, Math.floor(action.remainingSec)));
      if (to === state.clockSec) return state;
      const delta = state.clockSec - to;
      return {
        ...state,
        clockSec: to,
        activePenalties: adjustPenaltiesForClockDelta(state.activePenalties, delta, hockeyRulesFromState(state)),
      };
    }
    case "change_period":
      if (!canControlClock(state.role)) return state;
      return {
        ...state,
        period: action.period,
        clockSec: clockAfterPeriodChange(action.period, periodLengthsFromState(state)),
      };
    case "commit_clock": {
      if (!clockWriteAllowed(state, action.event.actorRole)) return state;
      const lengths = periodLengthsFromState(state);
      const maxSec = action.event.period === "OT" ? lengths.otLen : lengths.periodLen;
      const to = Math.max(0, Math.min(maxSec, action.toSec));
      if (to === state.clockSec) return state;
      const delta = state.clockSec - to;
      return withPrepended(state, action.event, {
        clockSec: to,
        activePenalties: adjustPenaltiesForClockDelta(state.activePenalties, delta, hockeyRulesFromState(state)),
      });
    }
    case "confirm_goal": {
      const rules = hockeyRulesFromState(state);
      const event = {
        ...action.event,
        penSnapshot: action.event.penSnapshot ?? state.activePenalties,
      };
      return withPrepended(state, event, {
        activePenalties: applyPowerPlayGoal(state.activePenalties, action.event.team, state.period, rules),
        lastSyncText: action.lastSyncText,
      });
    }
    case "confirm_penalty":
      return withPrepended(state, action.event, {
        activePenalties: enqueuePenalty(state.activePenalties, action.penalty, hockeyRulesFromState(state)),
        lastSyncText: action.lastSyncText,
      });
    case "set_ot_skaters":
      return { ...state, otSkaters: action.otSkaters };
    case "set_clock_input":
      return { ...state, clockInput: action.clockInput };
    case "add_shot":
      return withPrepended(state, action.event, { lastSyncText: action.lastSyncText });
    case "remove_shot": {
      const idx = state.events.findIndex(
        (e) => e.type === "shot" && e.side === action.side && e.period === state.period
      );
      if (idx === -1) return state;
      return { ...state, events: state.events.filter((_, i) => i !== idx) };
    }
    case "timeout":
      return withPrepended(state, action.event, { lastSyncText: action.lastSyncText });
    case "change_goalie": {
      const team = action.event.team;
      const inNo = action.event.playerNo ?? 0;
      const prevNo = team === "home" ? state.homeGoalie : state.awayGoalie;
      if (inNo === prevNo) return state;
      return withPrepended(state, action.event, {
        homeGoalie: team === "home" ? inNo : state.homeGoalie,
        awayGoalie: team === "away" ? inNo : state.awayGoalie,
        lastSyncText: action.lastSyncText,
      });
    }
    case "undo_last": {
      if (state.events.length === 0 || state.signedAt) return state;
      const latest = state.events[0];
      if (!latest) return state;
      const acked = (state.speakerAckedIds ?? []).filter((id) => id !== latest.id);
      if (latest.type === "goalie") {
        return {
          ...state,
          events: state.events.slice(1),
          homeGoalie: latest.team === "home" ? latest.prevGoalie ?? state.homeGoalie : state.homeGoalie,
          awayGoalie: latest.team === "away" ? latest.prevGoalie ?? state.awayGoalie : state.awayGoalie,
          speakerAckedIds: acked,
        };
      }
      if (latest.type === "clock") {
        if (latest.clockKind === "correct" || !action.correction) return state;
        return applyClockCorrection(state, latest, action.correction);
      }
      if (latest.type === "goal" && latest.penSnapshot) {
        return {
          ...state,
          events: state.events.slice(1),
          activePenalties: latest.penSnapshot,
          speakerAckedIds: acked,
        };
      }
      return {
        ...state,
        events: state.events.slice(1),
        activePenalties: releasePenalty(
          state.activePenalties,
          state.activePenalties.find((p) => p.eventId === latest.id)?.id ?? "",
          hockeyRulesFromState(state)
        ),
        speakerAckedIds: acked,
      };
    }
    case "clear_penalty":
      return {
        ...state,
        activePenalties: releasePenalty(state.activePenalties, action.penId, hockeyRulesFromState(state)),
      };
    case "sync_blocked":
      return { ...state, lastSyncText: action.lastSyncText };
    case "sync_demo":
      return {
        ...state,
        events: state.events.map((e) => ({ ...e, synced: true })),
        lastSyncText: action.lastSyncText,
      };
    case "toggle_offline":
      return { ...state, offlineSim: !state.offlineSim };
    case "assign_goalie_slot": {
      const locked = action.team === "home" ? state.homeLocked : state.awayLocked;
      if (locked) return state;
      if (action.team === "home") {
        return {
          ...state,
          homeLineup: { ...state.homeLineup, goalie: action.playerNo },
          homeGoalie: action.playerNo,
        };
      }
      return {
        ...state,
        awayLineup: { ...state.awayLineup, goalie: action.playerNo },
        awayGoalie: action.playerNo,
      };
    }
    case "assign_line_slot": {
      const locked = action.team === "home" ? state.homeLocked : state.awayLocked;
      if (locked) return state;
      const target = action.team === "home" ? state.homeLineup : state.awayLineup;
      const cleaned = target.lines.map((row) => row.map((cell) => (cell === action.playerNo ? null : cell)));
      const row = cleaned[action.lineIdx];
      if (!row) return state;
      row[action.slotIdx] = action.playerNo;
      const updated = { ...target, lines: cleaned };
      return action.team === "home" ? { ...state, homeLineup: updated } : { ...state, awayLineup: updated };
    }
    case "toggle_lineup_lock":
      return action.team === "home"
        ? { ...state, homeLocked: !state.homeLocked }
        : { ...state, awayLocked: !state.awayLocked };
    case "edit_event": {
      if (state.signedAt) return state;
      return {
        ...state,
        events: state.events.map((ev) => {
          if (ev.id !== action.id) return ev;
          if (ev.type === "clock" || ev.type === "pause") return ev;
          const pNo = action.playerText.trim() === "" ? ev.playerNo : Number(action.playerText);
          const a1 = action.assist1Text.trim() === "" ? null : Number(action.assist1Text);
          const a2 = action.assist2Text.trim() === "" ? null : Number(action.assist2Text);
          return {
            ...ev,
            timeStr: action.timeStr.trim() || ev.timeStr,
            playerNo: Number.isFinite(pNo) ? pNo : ev.playerNo,
            assist1: ev.type === "goal" ? (Number.isFinite(a1) ? a1 : null) : ev.assist1,
            assist2: ev.type === "goal" ? (Number.isFinite(a2) ? a2 : null) : ev.assist2,
            offence: ev.type === "penalty" ? action.offence || ev.offence : ev.offence,
            synced: !state.offlineSim,
            schemaversion: SCHEMA_VERSION,
          };
        }),
      };
    }
    case "correct_clock": {
      if (state.signedAt) return state;
      const target = state.events.find((e) => e.id === action.targetId);
      if (!target || target.type !== "clock") return state;
      return applyClockCorrection(state, target, action.event);
    }
    case "delete_event": {
      if (state.signedAt) return state;
      const target = state.events.find((e) => e.id === action.id);
      if (target?.type === "clock") {
        if (!action.correction) return state;
        return applyClockCorrection(state, target, action.correction);
      }
      let penalties = state.activePenalties;
      if (target?.type === "goal" && target.penSnapshot) {
        penalties = target.penSnapshot;
      } else {
        const pen = penalties.find((p) => p.eventId === action.id);
        if (pen) penalties = releasePenalty(penalties, pen.id, hockeyRulesFromState(state));
      }
      return {
        ...state,
        events: state.events.filter((e) => e.id !== action.id),
        activePenalties: penalties,
        speakerAckedIds: (state.speakerAckedIds ?? []).filter((id) => id !== action.id),
      };
    }
    case "set_clock_mode":
      if (!canControlClock(state.role)) return state;
      return { ...state, clockMode: action.mode };
    case "append_event":
      if (action.event.type === "clock" && !clockWriteAllowed(state, action.event.actorRole)) return state;
      return withPrepended(state, action.event);
    case "ack_speaker": {
      if (!state.events.some((event) => event.id === action.eventId)) return state;
      const current = state.speakerAckedIds ?? [];
      if (current.includes(action.eventId)) return state;
      return { ...state, speakerAckedIds: [...current, action.eventId] };
    }
    default:
      return state;
  }
}

/** Spelar upp en sekvens åtgärder. Används av klient och hubb vid omspelning. */
export function replayActions(initial: DemoState, actions: MatchAction[]): DemoState {
  return actions.reduce(matchReducer, initial);
}
