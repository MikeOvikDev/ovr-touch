import { useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from "react";
import { makeClockEvent, shouldLogSparseTick } from "../clock/clockLog";
import { MANUAL_CLOCK_BANNER, clockMarkForKind } from "../clock/clockSource";
import { ManualClockAdapter } from "../clock/manualClockAdapter";
import {
  createAnchor,
  defaultMonotonicMs,
  remainingFromAnchor,
  wholeRemainingSec,
  type ClockAnchor,
} from "../clock/monotonicClock";
import { SimulatedClockAdapter } from "../clock/simulatedClockAdapter";
import { requestScreenWakeLock, type WakeLockHandle } from "../clock/wakeLock";
import { hockeyRulesFromState } from "../rulesConfig";
import {
  AWAY_ROSTER,
  CUE_LABELS,
  DEFAULT_MUSIC,
  DEFAULT_OFFICIALS,
  DEFAULT_PAUSE,
  HOME_ROSTER,
  TRACKS,
  makeInitialState,
} from "../demoData";
import { useGrokTheme } from "../theme";
import { btnBase as makeBtnBase, cardStyle as makeCardStyle, phoneStyle, shellStyle as makeShellStyle } from "../ui/styles";
import {
  PENALTY_MINUTES,
  attackingTeam,
  canControlClock,
  deriveClockRunningFromLog,
  computeGameSituation,
  computeMatchStats,
  displayedClockSec,
  elapsedTimeStr as elapsedTimeStrWithLengths,
  formatClock,
  formatSpeakerText as formatSpeakerTextWithLengths,
  goalAttackedSide,
  parseMmSs,
  periodLengthSec as periodLengthSecWithLengths,
  periodLengthsFromState,
  remainingFromDisplayed,
  resolvedShotTeam as resolvedShotTeamWithSides,
  shotsAgainstSide as shotsAgainstSideWithSides,
  type ActivePenalty,
  type MatchEvent,
  type PeriodKey,
  type PeriodLengths,
  type RoleKey,
  type SideKey,
  type TeamKey,
} from "../matchLogic";
import { matchReducer, type MatchAction } from "../reducer";
import { clearClockRecoveryOnReset, recoveryRoleOnChoose } from "./clockRecovery";
import { syncStateRef } from "./syncStateRef";
import {
  getStorageWriteError,
  loadMatch,
  newEventId,
  nowHHMM,
  resetPersistedMatch,
  saveState,
  shuffledList,
  subscribeStorageWriteError,
  tabForRole,
} from "../storage";
import type { CueKey, DemoState, MusicState, PauseState, TabKey } from "../types";

function actionWritesMatchEvent(action: MatchAction): boolean {
  switch (action.type) {
    case "start_pause":
    case "end_pause":
    case "pause_tick":
    case "start_match":
    case "go_to_end":
    case "sign":
    case "commit_clock":
    case "confirm_goal":
    case "confirm_penalty":
    case "add_shot":
    case "timeout":
    case "change_goalie":
    case "undo_last":
    case "delete_event":
    case "correct_clock":
    case "append_event":
      return true;
    default:
      return false;
  }
}

export function useMatchApp(recordedAtNow: () => string = () => new Date().toISOString()) {
  const theme = useGrokTheme();
  const [boot] = useState(() => loadMatch());
  const [state, rawDispatch] = useReducer(matchReducer, boot.state);
  const stateRef = useRef(state);
  const interruptedClock = deriveClockRunningFromLog(boot.state.events);
  const recoveryPendingRef = useRef(interruptedClock);
  const [clockRecoveryWarning, setClockRecoveryWarning] = useState<string | null>(() =>
    interruptedClock
      ? canControlClock(boot.state.role)
        ? "Klockan gick när appen laddades om. Ett stopp loggas innan något annat skrivs."
        : "Klockan gick när appen laddades om. Välj tidtagare eller OVR så att stoppet kan loggas."
      : null
  );

  function applyAction(action: MatchAction): void {
    syncStateRef(stateRef, matchReducer, action);
    rawDispatch(action);
  }

  function logRecoveryStop(role: RoleKey): void {
    const prev = stateRef.current;
    const before = prev.events.length;
    applyAction({
      type: "append_event",
      event: makeClockEvent({
        id: newEventId(),
        period: prev.period,
        timeStr: elapsedTimeStrWithLengths(prev.period, prev.clockSec, periodLengthsFromState(prev)),
        kind: "stop",
        remainingSec: prev.clockSec,
        clockMark: clockMarkForKind(
          (prev.clockInput ?? "simulated") === "manual" ? "manual" : "simulated",
          (prev.clockInput ?? "simulated") !== "manual"
        ),
        actorRole: role,
        reason: "recovery",
        synced: true,
      }),
    });
    if (stateRef.current.events.length === before) return;
    recoveryPendingRef.current = false;
    setClockRecoveryWarning(
      "Klockan gick när appen laddades om. Stoppet är loggat som återställning. Starta klockan igen när spelet fortsätter."
    );
  }

  function dispatch(action: MatchAction): void {
    if (recoveryPendingRef.current) {
      if (action.type === "choose_role") {
        applyAction(action);
        const recoveryRole = recoveryRoleOnChoose(recoveryPendingRef.current, action.role);
        if (recoveryRole) logRecoveryStop(recoveryRole);
        return;
      }
      const role = stateRef.current.role;
      if (role && canControlClock(role)) {
        logRecoveryStop(role);
      } else if (actionWritesMatchEvent(action)) {
        return;
      }
    }
    applyAction(action);
  }
  const persistRef = useRef(boot.persist);
  const [tab, setTab] = useState<TabKey>(() => tabForRole(boot.state.role));
  const [clockRunning, setClockRunningState] = useState<boolean>(false);
  const loadError = boot.error;
  const [writeError, setWriteError] = useState<string | null>(() => getStorageWriteError());
  const clockRunningRef = useRef(false);
  const [clockAnchor, setClockAnchor] = useState<ClockAnchor>(() =>
    createAnchor(boot.state.clockSec, defaultMonotonicMs(), false)
  );
  const clockAnchorRef = useRef(clockAnchor);
  const [displayClockSec, setDisplayClockSec] = useState<number>(() => boot.state.clockSec);
  const simulatedClockRef = useRef(new SimulatedClockAdapter(boot.state.clockSec));
  const manualClockRef = useRef(new ManualClockAdapter(boot.state.clockSec));
  const lastLoggedElapsedRef = useRef<number | null>(null);
  const wakeLockRef = useRef<WakeLockHandle | null>(null);
  const [wakeLockMethod, setWakeLockMethod] = useState<string>("none");

  useEffect(() => subscribeStorageWriteError(() => setWriteError(getStorageWriteError())), []);

  useLayoutEffect(() => {
    stateRef.current = state;
    clockRunningRef.current = clockRunning;
  }, [state, clockRunning]);

  useLayoutEffect(() => {
    if (!recoveryPendingRef.current) return;
    const role = stateRef.current.role;
    if (role && canControlClock(role)) logRecoveryStop(role);
    // Återställningsstoppet ska skrivas en gång vid start, innan andra händelser.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const music: MusicState = state.music ?? DEFAULT_MUSIC;
  const pendingCueRef = useRef<CueKey | null>(null);
  const prevRunRef = useRef<boolean>(false);

  const lengths: PeriodLengths = periodLengthsFromState(state);
  const periodLen = lengths.periodLen;
  const otLen = lengths.otLen;
  const clockMode: "down" | "up" = state.clockMode ?? "down";
  const clockInput: "simulated" | "manual" = state.clockInput ?? "simulated";
  const clockMark = clockMarkForKind(clockInput === "manual" ? "manual" : "simulated", clockInput !== "manual");
  const manualClock = clockInput === "manual";
  const rules = hockeyRulesFromState(state);
  const otSkaters: 3 | 4 = rules.otSkaters;
  const pause: PauseState = state.pause ?? DEFAULT_PAUSE;
  const numPeriods: 2 | 3 = state.numPeriods ?? 3;
  const phase = state.phase ?? "prep";
  const officials = state.officials ?? DEFAULT_OFFICIALS;
  const approve = state.approve ?? { home: false, away: false };
  const signed = !!state.signedAt;
  const homeDefendsP1: SideKey = state.homeDefendsP1 ?? "sekretariat";
  const otHomeDefends = state.otHomeDefends ?? null;

  function periodLengthSec(p: PeriodKey): number {
    return periodLengthSecWithLengths(p, lengths);
  }
  function elapsedTimeStr(period: PeriodKey, remainingSec: number): string {
    return elapsedTimeStrWithLengths(period, remainingSec, lengths);
  }
  function formatSpeakerText(ev: MatchEvent): string {
    return formatSpeakerTextWithLengths(ev, lengths);
  }
  function dispSec(internal: number): number {
    return displayedClockSec(internal, state.period, clockMode, lengths);
  }

  function setClockRunning(next: boolean | ((running: boolean) => boolean)): void {
    if (!canControlClock(stateRef.current.role)) return;
    const value = typeof next === "function" ? next(clockRunningRef.current) : next;
    const now = defaultMonotonicMs();
    const remaining = remainingFromAnchor(clockAnchorRef.current, now);
    if (value) {
      if ((stateRef.current.clockInput ?? "simulated") === "manual") {
        manualClockRef.current.operatorSetRemaining(remaining);
        manualClockRef.current.operatorStart();
      } else {
        simulatedClockRef.current.simulateBoardSetRemaining(remaining);
        simulatedClockRef.current.simulateBoardStart();
      }
    } else if (clockRunningRef.current) {
      if ((stateRef.current.clockInput ?? "simulated") === "manual") {
        manualClockRef.current.operatorStop();
      } else {
        simulatedClockRef.current.simulateBoardStop();
      }
    }
    const anchor = createAnchor(remaining, now, value);
    clockAnchorRef.current = anchor;
    setClockAnchor(anchor);
    setDisplayClockSec(Math.floor(remaining));
    setClockRunningState(value);
  }
  function fromDisp(shown: number): number {
    return remainingFromDisplayed(shown, state.period, clockMode, lengths);
  }

  function noteEvent(prev: DemoState, note: string): MatchEvent {
    return {
      id: newEventId(),
      type: "pause",
      team: "home",
      period: prev.period,
      timeStr: elapsedTimeStrWithLengths(prev.period, prev.clockSec, periodLengthsFromState(prev)),
      note,
      synced: true,
    };
  }

  function syncText(prev: DemoState): string {
    return prev.offlineSim ? "Offline-kö (väntar på nät)" : "Synkad (demo) kl. " + nowHHMM();
  }

  function setMusic(patch: Partial<MusicState>): void {
    dispatch({ type: "set_music", patch });
  }

  function cue(k: CueKey): void {
    const current = stateRef.current.music ?? DEFAULT_MUSIC;
    dispatch({ type: "cue", cue: k, label: CUE_LABELS[k], track: current.map[k] });
  }

  function cueOnStop(k: CueKey): void {
    if (clockRunning) pendingCueRef.current = k;
    else cue(k);
  }

  const [pauseText, setPauseText] = useState<string>("");
  const [pauseLenText, setPauseLenText] = useState<string>("");

  function setPause(patch: Partial<PauseState>): void {
    dispatch({ type: "set_pause", patch });
  }

  function startPause(): void {
    const prev = stateRef.current;
    const p = prev.pause ?? DEFAULT_PAUSE;
    const base = p.mode === "random" ? TRACKS.map((_, i) => i) : p.selected.length > 0 ? p.selected : [1];
    const order = p.mode === "random" || p.shuffle ? shuffledList(base) : base;
    dispatch({
      type: "start_pause",
      order,
      event: noteEvent(prev, "Paus startad (" + formatClock(p.length) + ")"),
    });
  }

  function endPause(note: string): void {
    const prev = stateRef.current;
    dispatch({ type: "end_pause", note, event: noteEvent(prev, note) });
  }

  function adjustPause(d: number): void {
    dispatch({ type: "adjust_pause", delta: d });
  }

  useEffect(() => {
    if (prevRunRef.current === clockRunning) return;
    prevRunRef.current = clockRunning;
    if (clockRunning) {
      pendingCueRef.current = null;
      endPause("Paus avslutad – klockan startade");
      dispatch({ type: "silence_on_clock_start" });
    } else {
      if (state.clockSec <= 0 && !pendingCueRef.current) {
        startPause();
      } else {
        const k = pendingCueRef.current ?? (state.clockSec <= 0 ? "periodslut" : "paus");
        pendingCueRef.current = null;
        cue(k);
      }
    }
    // Samma ofullständiga beroendelista som prototypen, så klockstart beter sig likadant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clockRunning]);

  useEffect(() => {
    if (!pause.active) return;
    const id = window.setInterval(() => {
      const prev = stateRef.current;
      dispatch({ type: "pause_tick", endEvent: noteEvent(prev, "Paus slut") });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pause.active]);

  const [bankidPending, setBankidPending] = useState<boolean>(false);
  const [periodLenText, setPeriodLenText] = useState<string>("");
  const [otLenText, setOtLenText] = useState<string>("");
  const [pauseLenText2, setPauseLenText2] = useState<string>("");

  function patchState(patch: Partial<DemoState>): void {
    dispatch({ type: "patch", patch });
  }

  function savePeriodLen(): void {
    const v = parseMmSs(periodLenText);
    if (v === null || v <= 0) return;
    dispatch({ type: "set_period_len", seconds: v });
    setPeriodLenText("");
  }

  function saveOtLen(): void {
    const v = parseMmSs(otLenText);
    if (v === null || v <= 0) return;
    dispatch({ type: "set_ot_len", seconds: v });
    setOtLenText("");
  }

  function startMatch(): void {
    setClockRunning(false);
    lastLoggedElapsedRef.current = 0;
    dispatch({ type: "start_match", event: noteEvent(stateRef.current, "Match startad") });
    const startAnchor = createAnchor(stateRef.current.periodLen ?? 20 * 60, defaultMonotonicMs(), false);
    clockAnchorRef.current = startAnchor;
    setClockAnchor(startAnchor);
    setDisplayClockSec(startAnchor.remainingSec);
    setTab(tabForRole(state.role));
  }

  function goToEnd(): void {
    setClockRunning(false);
    dispatch({ type: "go_to_end", event: noteEvent(stateRef.current, "Match avslutad – protokoll öppnat") });
    setTab("match");
  }

  function signBankId(): void {
    setBankidPending(true);
    window.setTimeout(() => {
      setBankidPending(false);
      dispatch({
        type: "sign",
        signedAt: nowHHMM(),
        event: noteEvent(stateRef.current, "Protokoll signerat av domare (BankID, demo)"),
      });
    }, 2500);
  }

  const [mvTeam, setMvTeam] = useState<TeamKey | null>(null);
  const [toConfirm, setToConfirm] = useState<TeamKey | null>(null);
  const [goalTeam, setGoalTeam] = useState<TeamKey | null>(null);
  const [goalStep, setGoalStep] = useState<"scorer" | "a1" | "a2" | "confirm">("scorer");
  const [goalScorer, setGoalScorer] = useState<number | null>(null);
  const [goalA1, setGoalA1] = useState<number | null>(null);
  const [goalA2, setGoalA2] = useState<number | null>(null);
  const [goalTime, setGoalTime] = useState<string>("00:00");
  const [goalGs, setGoalGs] = useState<string>("EQ");
  const [goalEng, setGoalEng] = useState<boolean>(false);
  const [goalPlusLine, setGoalPlusLine] = useState<number>(1);
  const [goalMinusLine, setGoalMinusLine] = useState<number>(1);

  const [penTeam, setPenTeam] = useState<TeamKey | null>(null);
  const [penPlayer, setPenPlayer] = useState<number | null>(null);
  const [penMin, setPenMin] = useState<number>(2);
  const [penOffence, setPenOffence] = useState<string>("Hakning");
  const [penTime, setPenTime] = useState<string>("00:00");

  const [lineupTeam, setLineupTeam] = useState<TeamKey>("home");
  const [selectedRosterNo, setSelectedRosterNo] = useState<number | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTime, setEditTime] = useState<string>("");
  const [editPlayer, setEditPlayer] = useState<string>("");
  const [editA1, setEditA1] = useState<string>("");
  const [editA2, setEditA2] = useState<string>("");
  const [editOffence, setEditOffence] = useState<string>("");

  const [adjOpen, setAdjOpen] = useState<boolean>(false);
  const [adjSec, setAdjSec] = useState<number>(0);
  const [adjText, setAdjText] = useState<string>("");
  const [adjErr, setAdjErr] = useState<string>("");
  const [adjWasRunning, setAdjWasRunning] = useState<boolean>(false);
  const lastTapRef = useRef<number>(0);

  function commitClock(newSec: number): void {
    const prev = stateRef.current;
    if (!canControlClock(prev.role) || !prev.role) return;
    const maxSec = periodLengthSecWithLengths(prev.period, periodLengthsFromState(prev));
    const to = Math.max(0, Math.min(maxSec, newSec));
    if (to === prev.clockSec) return;
    const ev: MatchEvent = {
      id: newEventId(),
      type: "clock",
      team: "home",
      period: prev.period,
      timeStr: elapsedTimeStrWithLengths(prev.period, to, periodLengthsFromState(prev)),
      fromSec: prev.clockSec,
      toSec: to,
      penSnapshot: prev.activePenalties,
      actorRole: prev.role,
      synced: true,
    };
    dispatch({ type: "commit_clock", toSec: to, event: { ...ev, clockKind: "adjust" } });
    const now = defaultMonotonicMs();
    const anchor = createAnchor(to, now, clockRunningRef.current);
    clockAnchorRef.current = anchor;
    setClockAnchor(anchor);
    setDisplayClockSec(to);
    if ((prev.clockInput ?? "simulated") === "manual") {
      manualClockRef.current.operatorSetRemaining(to);
    } else {
      simulatedClockRef.current.simulateBoardSetRemaining(to);
    }
  }

  function openAdjust(): void {
    setAdjWasRunning(clockRunning);
    setClockRunning(false);
    setAdjSec(state.clockSec);
    setAdjText(formatClock(dispSec(state.clockSec)));
    setAdjErr("");
    setAdjOpen(true);
  }

  function handleClockTap(): void {
    const now = Date.now();
    if (now - lastTapRef.current < 400) {
      lastTapRef.current = 0;
      openAdjust();
    } else {
      lastTapRef.current = now;
    }
  }

  function nudgeAdjust(delta: number): void {
    const maxSec = periodLengthSec(state.period);
    const next = Math.max(0, Math.min(maxSec, adjSec + (clockMode === "down" ? delta : -delta)));
    setAdjSec(next);
    setAdjText(formatClock(dispSec(next)));
    setAdjErr("");
  }

  function onAdjText(v: string): void {
    setAdjText(v);
    const m = /^(\d{1,2}):([0-5]\d)$/.exec(v.trim());
    const maxSec = periodLengthSec(state.period);
    if (!m) {
      setAdjErr("Skriv tiden som mm:ss, t.ex. 12:30");
      return;
    }
    const sec = Number(m[1]) * 60 + Number(m[2]);
    if (sec > maxSec) {
      setAdjErr("Tiden måste vara mellan 00:00 och " + formatClock(maxSec));
      return;
    }
    setAdjSec(fromDisp(sec));
    setAdjErr("");
  }

  function closeAdjust(save: boolean): void {
    if (save) {
      if (adjErr) return;
      commitClock(adjSec);
    }
    setAdjOpen(false);
    if (adjWasRunning) setClockRunning(true);
  }

  useEffect(() => {
    if (!persistRef.current) return;
    saveState(state);
  }, [state]);

  useEffect(() => {
    if (!clockRunning) {
      setDisplayClockSec(state.clockSec);
      return;
    }
    let frame = 0;
    const tick = () => {
      const now = defaultMonotonicMs();
      const remaining = wholeRemainingSec(clockAnchorRef.current, now);
      setDisplayClockSec(remaining);
      const prev = stateRef.current;
      const elapsed = prev.clockSec - remaining;
      if (elapsed > 0) {
        dispatch({ type: "clock_elapsed", elapsedSec: elapsed });
        const lengthsNow = periodLengthsFromState(prev);
        const total = prev.period === "OT" ? lengthsNow.otLen : lengthsNow.periodLen;
        const elapsedPlay = Math.max(0, total - remaining);
        const interval = hockeyRulesFromState(prev).clockTickLogIntervalSec;
        if (shouldLogSparseTick(lastLoggedElapsedRef.current, elapsedPlay, interval)) {
          lastLoggedElapsedRef.current = elapsedPlay - (elapsedPlay % interval);
          dispatch({
            type: "append_event",
            event: makeClockEvent({
              id: newEventId(),
              period: prev.period,
              timeStr: elapsedTimeStrWithLengths(prev.period, remaining, lengthsNow),
              kind: "tick",
              remainingSec: remaining,
              clockMark: clockMarkForKind(
                (prev.clockInput ?? "simulated") === "manual" ? "manual" : "simulated",
                (prev.clockInput ?? "simulated") !== "manual"
              ),
              actorRole: prev.role ?? undefined,
              synced: true,
            }),
          });
        }
      }
      if (remaining <= 0) {
        setClockRunning(false);
        return;
      }
      frame = window.requestAnimationFrame(tick);
    };
    frame = window.requestAnimationFrame(tick);
    const onVisible = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onVisible);
    };
    // Klockan läses från det monotona ankaret. setClockRunning synkar adaptern.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clockRunning]);

  useEffect(() => {
    if (clockRunning && state.clockSec <= 0) {
      setClockRunning(false);
    }
  }, [clockRunning, state.clockSec]);

  useEffect(() => {
    if (!clockRunning) return;
    const prev = stateRef.current;
    dispatch({
      type: "append_event",
      event: makeClockEvent({
        id: newEventId(),
        period: prev.period,
        timeStr: elapsedTimeStrWithLengths(prev.period, prev.clockSec, periodLengthsFromState(prev)),
        kind: "start",
        remainingSec: prev.clockSec,
        clockMark: clockMarkForKind(
          (prev.clockInput ?? "simulated") === "manual" ? "manual" : "simulated",
          (prev.clockInput ?? "simulated") !== "manual"
        ),
        actorRole: prev.role ?? undefined,
        synced: true,
      }),
    });
    return () => {
      const stopped = stateRef.current;
      dispatch({
        type: "append_event",
        event: makeClockEvent({
          id: newEventId(),
          period: stopped.period,
          timeStr: elapsedTimeStrWithLengths(stopped.period, stopped.clockSec, periodLengthsFromState(stopped)),
          kind: "stop",
          remainingSec: stopped.clockSec,
          clockMark: clockMarkForKind(
            (stopped.clockInput ?? "simulated") === "manual" ? "manual" : "simulated",
            (stopped.clockInput ?? "simulated") !== "manual"
          ),
          actorRole: stopped.role ?? undefined,
          synced: true,
        }),
      });
    };
    // Logga bara övergången start/stopp, inte varje omrendering.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clockRunning]);

  useEffect(() => {
    const inMatch = (state.phase ?? "prep") === "match";
    if (!inMatch) {
      void wakeLockRef.current?.release();
      wakeLockRef.current = null;
      setWakeLockMethod("none");
      return;
    }
    let cancelled = false;
    const acquire = async () => {
      await wakeLockRef.current?.release();
      const handle = await requestScreenWakeLock();
      if (cancelled) {
        await handle.release();
        return;
      }
      wakeLockRef.current = handle;
      setWakeLockMethod(handle.method);
    };
    void acquire();
    const onVisible = () => {
      if (document.visibilityState === "visible") void acquire();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisible);
      void wakeLockRef.current?.release();
      wakeLockRef.current = null;
    };
  }, [state.phase]);

  function resolvedShotTeam(ev: MatchEvent): TeamKey {
    return resolvedShotTeamWithSides(ev, homeDefendsP1, state.numPeriods ?? 3, otHomeDefends);
  }

  const stats = useMemo(
    () =>
      computeMatchStats(
        state.events,
        state.homeDefendsP1 ?? "sekretariat",
        state.numPeriods ?? 3,
        state.otHomeDefends ?? null
      ),
    [state.events, state.homeDefendsP1, state.numPeriods, state.otHomeDefends]
  );

  const speakerEvents = useMemo(
    () => state.events.filter((e) => e.type !== "shot" && e.type !== "clock"),
    [state.events]
  );

  function changePeriod(p: PeriodKey): void {
    if (!canControlClock(stateRef.current.role)) return;
    setClockRunning(false);
    dispatch({ type: "change_period", period: p });
    lastLoggedElapsedRef.current = 0;
    const lengthsNow = periodLengthsFromState(stateRef.current);
    const remaining = p === "OT" ? lengthsNow.otLen : lengthsNow.periodLen;
    const anchor = createAnchor(remaining, defaultMonotonicMs(), false);
    clockAnchorRef.current = anchor;
    setClockAnchor(anchor);
    setDisplayClockSec(remaining);
  }

  function adjustClock(delta: number): void {
    commitClock(state.clockSec + (clockMode === "down" ? delta : -delta));
  }

  function openGoalWizard(team: TeamKey): void {
    setClockRunning(false);
    setPenTeam(null);
    setGoalTeam(team);
    setGoalStep("scorer");
    setGoalScorer(null);
    setGoalA1(null);
    setGoalA2(null);
    setGoalTime(elapsedTimeStr(state.period, state.clockSec));
    setGoalGs(
      computeGameSituation(team, state.activePenalties, {
        period: state.period,
        rules: hockeyRulesFromState(state),
      })
    );
    setGoalEng(false);
    setGoalPlusLine(1);
    setGoalMinusLine(1);
  }

  function confirmGoal(): void {
    if (!goalTeam || goalScorer === null) return;
    cueOnStop(goalTeam === "home" ? "malHemma" : "malBorta");
    const prev = stateRef.current;
    const ev: MatchEvent = {
      id: newEventId(),
      type: "goal",
      team: goalTeam,
      period: state.period,
      timeStr: goalTime,
      playerNo: goalScorer,
      assist1: goalA1,
      assist2: goalA2,
      gs: goalGs,
      eng: goalEng,
      plusLine: goalPlusLine,
      minusLine: goalMinusLine,
      side: goalAttackedSide(goalTeam, state.period, homeDefendsP1, state.numPeriods ?? 3, otHomeDefends),
      synced: !state.offlineSim,
    };
    dispatch({ type: "confirm_goal", event: ev, lastSyncText: syncText(prev) });
    setGoalTeam(null);
  }

  function openPenaltyWizard(team: TeamKey): void {
    setClockRunning(false);
    setGoalTeam(null);
    setPenTeam(team);
    setPenPlayer(null);
    setPenMin(2);
    setPenOffence("Hakning");
    setPenTime(elapsedTimeStr(state.period, state.clockSec));
  }

  function confirmPenalty(): void {
    if (!penTeam || penPlayer === null) return;
    cueOnStop("utvisning");
    const meta = PENALTY_MINUTES.find((m) => m.min === penMin) ?? PENALTY_MINUTES[0];
    const evId = newEventId();
    const ev: MatchEvent = {
      id: evId,
      type: "penalty",
      team: penTeam,
      period: state.period,
      timeStr: penTime,
      playerNo: penPlayer,
      minutes: penMin,
      offence: penOffence,
      synced: !state.offlineSim,
    };
    const activePen: ActivePenalty = {
      id: "pen_" + evId,
      eventId: evId,
      team: penTeam,
      playerNo: penPlayer,
      minutes: penMin,
      offence: penOffence,
      remainingSec: penMin * 60,
      countsShorthanded: meta.sh,
    };
    dispatch({
      type: "confirm_penalty",
      event: ev,
      penalty: activePen,
      lastSyncText: syncText(stateRef.current),
    });
    setPenTeam(null);
  }

  function addShotOnSide(side: SideKey): void {
    const team = attackingTeam(side, state.period, homeDefendsP1, state.numPeriods ?? 3, otHomeDefends);
    const ev: MatchEvent = {
      id: newEventId(),
      type: "shot",
      team,
      side,
      period: state.period,
      timeStr: elapsedTimeStr(state.period, state.clockSec),
      synced: !state.offlineSim,
    };
    dispatch({ type: "add_shot", event: ev, lastSyncText: syncText(stateRef.current) });
  }

  function removeShotOnSide(side: SideKey): void {
    dispatch({ type: "remove_shot", side });
  }

  function eventLabel(ev: MatchEvent): string {
    const base = ev.type === "shot" ? formatSpeakerText({ ...ev, team: resolvedShotTeam(ev) }) : formatSpeakerText(ev);
    if (ev.clockSource === "manuell" && !base.includes("klocka: manuell")) {
      return base + " klocka: manuell";
    }
    return base;
  }

  function loseClockSignal(): void {
    const prev = stateRef.current;
    if (!canControlClock(prev.role)) return;
    if ((prev.clockInput ?? "simulated") === "manual") return;
    simulatedClockRef.current.simulateSignalLost();
    const remaining = remainingFromAnchor(clockAnchorRef.current, defaultMonotonicMs());
    manualClockRef.current.operatorSetRemaining(remaining);
    if (clockRunningRef.current) manualClockRef.current.operatorStart();
    dispatch({ type: "set_clock_input", clockInput: "manual" });
    dispatch({
      type: "append_event",
      event: makeClockEvent({
        id: newEventId(),
        period: prev.period,
        timeStr: elapsedTimeStrWithLengths(prev.period, prev.clockSec, periodLengthsFromState(prev)),
        kind: "signal_lost",
        remainingSec: prev.clockSec,
        clockMark: "manuell",
        actorRole: prev.role ?? undefined,
        synced: true,
      }),
    });
  }

  function restoreClockSignal(): void {
    const prev = stateRef.current;
    if (!canControlClock(prev.role)) return;
    if ((prev.clockInput ?? "simulated") !== "manual") return;
    simulatedClockRef.current.simulateSignalRestored();
    const remaining = remainingFromAnchor(clockAnchorRef.current, defaultMonotonicMs());
    simulatedClockRef.current.simulateBoardSetRemaining(remaining);
    if (clockRunningRef.current) simulatedClockRef.current.simulateBoardStart();
    dispatch({ type: "set_clock_input", clockInput: "simulated" });
    dispatch({
      type: "append_event",
      event: makeClockEvent({
        id: newEventId(),
        period: prev.period,
        timeStr: elapsedTimeStrWithLengths(prev.period, prev.clockSec, periodLengthsFromState(prev)),
        kind: "signal_restored",
        remainingSec: prev.clockSec,
        clockMark: "simulerad",
        actorRole: prev.role ?? undefined,
        synced: true,
      }),
    });
  }

  function setOtSkaters(next: 3 | 4): void {
    dispatch({ type: "set_ot_skaters", otSkaters: next });
  }

  function shotsAgainstSide(side: SideKey, period?: PeriodKey): number {
    return shotsAgainstSideWithSides(
      state.events,
      side,
      homeDefendsP1,
      state.numPeriods ?? 3,
      otHomeDefends,
      period
    );
  }

  function chooseRole(role: RoleKey): void {
    dispatch({ type: "choose_role", role });
    setTab(tabForRole(role));
  }

  const timeoutsUsed: Record<TeamKey, number> = {
    home: state.events.filter((e) => e.type === "timeout" && e.team === "home").length,
    away: state.events.filter((e) => e.type === "timeout" && e.team === "away").length,
  };

  function timeoutLabel(team: TeamKey): string {
    const name = team === "home" ? "Hemma" : "Borta";
    if (toConfirm === team) return "Timeout " + name + " igen? Tryck för att bekräfta";
    return timeoutsUsed[team] > 0 ? "Timeout " + name + " (Använd)" : "Timeout " + name;
  }

  function requestTimeout(team: TeamKey): void {
    if (timeoutsUsed[team] > 0 && toConfirm !== team) {
      setToConfirm(team);
      return;
    }
    setToConfirm(null);
    cueOnStop("timeout");
    setClockRunning(false);
    const ev: MatchEvent = {
      id: newEventId(),
      type: "timeout",
      team,
      period: state.period,
      timeStr: elapsedTimeStr(state.period, state.clockSec),
      synced: !state.offlineSim,
    };
    dispatch({ type: "timeout", event: ev, lastSyncText: syncText(stateRef.current) });
  }

  function changeGoalie(team: TeamKey, inNo: number): void {
    const prevNo = team === "home" ? state.homeGoalie : state.awayGoalie;
    setMvTeam(null);
    if (inNo === prevNo) return;
    const ev: MatchEvent = {
      id: newEventId(),
      type: "goalie",
      team,
      period: state.period,
      timeStr: elapsedTimeStr(state.period, state.clockSec),
      playerNo: inNo,
      prevGoalie: prevNo,
      synced: !state.offlineSim,
    };
    dispatch({ type: "change_goalie", event: ev, lastSyncText: syncText(stateRef.current) });
  }

  function clockCorrectionEvent(target: MatchEvent): MatchEvent | null {
    const prev = stateRef.current;
    if (!prev.role || !canControlClock(prev.role)) return null;
    const restore = target.clockKind === "adjust" || target.clockKind === "correct" || (target.clockKind === undefined && target.fromSec !== undefined);
    const toSec = restore ? (target.fromSec ?? prev.clockSec) : prev.clockSec;
    return makeClockEvent({
      id: newEventId(),
      period: prev.period,
      timeStr: elapsedTimeStrWithLengths(prev.period, toSec, periodLengthsFromState(prev)),
      kind: "correct",
      remainingSec: prev.clockSec,
      fromSec: prev.clockSec,
      toSec,
      clockMark: clockMarkForKind(
        (prev.clockInput ?? "simulated") === "manual" ? "manual" : "simulated",
        (prev.clockInput ?? "simulated") !== "manual"
      ),
      correctsEventId: target.id,
      penSnapshot: prev.activePenalties,
      actorRole: prev.role,
      recordedAt: recordedAtNow(),
      synced: true,
    });
  }

  function syncClockAnchor(remainingSec: number): void {
    const anchor = createAnchor(remainingSec, defaultMonotonicMs(), clockRunningRef.current);
    clockAnchorRef.current = anchor;
    setClockAnchor(anchor);
    setDisplayClockSec(remainingSec);
  }

  function undoLastEvent(): void {
    if (state.events.length === 0 || state.signedAt) return;
    const latest = state.events[0];
    if (latest?.type === "clock") {
      const correction = clockCorrectionEvent(latest);
      if (!correction) return;
      dispatch({ type: "undo_last", correction });
      if (correction.toSec !== undefined) syncClockAnchor(correction.toSec);
      return;
    }
    dispatch({ type: "undo_last" });
  }

  function clearPenaltyEarly(penId: string): void {
    dispatch({ type: "clear_penalty", penId });
  }

  function syncDemoToSif(): void {
    if (!state.signedAt) {
      dispatch({ type: "sync_blocked", lastSyncText: "Protokollet måste signeras av domaren först (demo)" });
      return;
    }
    if (state.offlineSim) {
      dispatch({
        type: "sync_blocked",
        lastSyncText: "Offline-läge på: " + stats.unsyncedCount + " händelser kvar i kö",
      });
      return;
    }
    dispatch({ type: "sync_demo", lastSyncText: "Synkad (demo) kl. " + nowHHMM() });
  }

  function resetDemo(): void {
    setClockRunning(false);
    setGoalTeam(null);
    setPenTeam(null);
    setEditingId(null);
    const clearedRecovery = clearClockRecoveryOnReset();
    recoveryPendingRef.current = clearedRecovery.pending;
    setClockRecoveryWarning(clearedRecovery.warning);
    const fresh = makeInitialState();
    dispatch({ type: "reset" });
    persistRef.current = true;
    saveState(fresh);
    lastLoggedElapsedRef.current = null;
    const anchor = createAnchor(fresh.clockSec, defaultMonotonicMs(), false);
    clockAnchorRef.current = anchor;
    setClockAnchor(anchor);
    setDisplayClockSec(fresh.clockSec);
    simulatedClockRef.current = new SimulatedClockAdapter(fresh.clockSec);
    manualClockRef.current = new ManualClockAdapter(fresh.clockSec);
    void resetPersistedMatch();
    setTab("intro");
  }

  function assignToGoalieSlot(): void {
    if (selectedRosterNo === null) return;
    dispatch({ type: "assign_goalie_slot", team: lineupTeam, playerNo: selectedRosterNo });
    setSelectedRosterNo(null);
  }

  function assignToLineSlot(lineIdx: number, slotIdx: number): void {
    if (selectedRosterNo === null) return;
    dispatch({
      type: "assign_line_slot",
      team: lineupTeam,
      lineIdx,
      slotIdx,
      playerNo: selectedRosterNo,
    });
    setSelectedRosterNo(null);
  }

  function toggleLockLineup(): void {
    setSelectedRosterNo(null);
    dispatch({ type: "toggle_lineup_lock", team: lineupTeam });
  }

  function startEditEvent(ev: MatchEvent): void {
    if (ev.type === "clock" || ev.type === "pause" || state.signedAt) return;
    setEditingId(ev.id);
    setEditTime(ev.timeStr);
    setEditPlayer(ev.playerNo !== undefined ? String(ev.playerNo) : "");
    setEditA1(ev.assist1 ? String(ev.assist1) : "");
    setEditA2(ev.assist2 ? String(ev.assist2) : "");
    setEditOffence(ev.offence ?? "");
  }

  function saveEditEvent(id: string): void {
    dispatch({
      type: "edit_event",
      id,
      timeStr: editTime,
      playerText: editPlayer,
      assist1Text: editA1,
      assist2Text: editA2,
      offence: editOffence,
    });
    setEditingId(null);
  }

  function deleteEvent(id: string): void {
    if (state.signedAt) return;
    const target = state.events.find((event) => event.id === id);
    if (target?.type === "clock") {
      const correction = clockCorrectionEvent(target);
      if (!correction) return;
      dispatch({ type: "delete_event", id, correction });
      if (correction.toSec !== undefined) syncClockAnchor(correction.toSec);
      if (editingId === id) setEditingId(null);
      return;
    }
    dispatch({ type: "delete_event", id });
    if (editingId === id) setEditingId(null);
  }

  function goalieLabel(no: number): string {
    return no === 0 ? "Tom kasse" : "#" + no;
  }

  const inMatch = phase === "match";
  const clockBarBg = manualClock ? "#c9a227" : clockRunning ? "#0b7a3e" : "#b42318";
  const shellStyle = makeShellStyle(theme, inMatch);
  const cardStyle = makeCardStyle(theme);
  const btnBase = makeBtnBase(theme);
  const homeAccent = theme.dataviz.categorical[0] ?? "#1084FE";
  const awayAccent = theme.dataviz.categorical[1] ?? "#FF9800";
  const rosterForGoal = goalTeam === "away" ? AWAY_ROSTER : HOME_ROSTER;
  const rosterForPen = penTeam === "away" ? AWAY_ROSTER : HOME_ROSTER;
  const currentLineupRoster = lineupTeam === "home" ? HOME_ROSTER : AWAY_ROSTER;
  const currentLineup = lineupTeam === "home" ? state.homeLineup : state.awayLineup;
  const currentLocked = lineupTeam === "home" ? state.homeLocked : state.awayLocked;

  return {
    theme,
    loadError,
    writeError,
    clockRecoveryWarning,
    inMatch,
    clockBarBg,
    shellStyle,
    phoneStyle,
    cardStyle,
    btnBase,
    homeAccent,
    awayAccent,
    rosterForGoal,
    rosterForPen,
    currentLineupRoster,
    currentLineup,
    currentLocked,
    state,
    dispatch,
    tab,
    setTab,
    clockRunning,
    setClockRunning,
    displayClockSec,
    clockInput,
    clockMark,
    manualClock,
    manualClockBanner: MANUAL_CLOCK_BANNER,
    otSkaters,
    wakeLockMethod,
    loseClockSignal,
    restoreClockSignal,
    setOtSkaters,
    music,
    pause,
    pauseText,
    setPauseText,
    pauseLenText,
    setPauseLenText,
    pauseLenText2,
    setPauseLenText2,
    lengths,
    periodLen,
    otLen,
    clockMode,
    numPeriods,
    phase,
    officials,
    approve,
    signed,
    homeDefendsP1,
    otHomeDefends,
    periodLengthSec,
    elapsedTimeStr,
    formatSpeakerText,
    dispSec,
    fromDisp,
    setMusic,
    setPause,
    startPause,
    endPause,
    adjustPause,
    bankidPending,
    periodLenText,
    setPeriodLenText,
    otLenText,
    setOtLenText,
    patchState,
    savePeriodLen,
    saveOtLen,
    startMatch,
    goToEnd,
    signBankId,
    mvTeam,
    setMvTeam,
    toConfirm,
    goalTeam,
    setGoalTeam,
    goalStep,
    setGoalStep,
    goalScorer,
    setGoalScorer,
    goalA1,
    setGoalA1,
    goalA2,
    setGoalA2,
    goalTime,
    setGoalTime,
    goalGs,
    setGoalGs,
    goalEng,
    setGoalEng,
    goalPlusLine,
    setGoalPlusLine,
    goalMinusLine,
    setGoalMinusLine,
    penTeam,
    setPenTeam,
    penPlayer,
    setPenPlayer,
    penMin,
    setPenMin,
    penOffence,
    setPenOffence,
    penTime,
    lineupTeam,
    setLineupTeam,
    selectedRosterNo,
    setSelectedRosterNo,
    editingId,
    setEditingId,
    editTime,
    setEditTime,
    editPlayer,
    setEditPlayer,
    editA1,
    setEditA1,
    editA2,
    setEditA2,
    editOffence,
    setEditOffence,
    adjOpen,
    adjSec,
    adjText,
    adjErr,
    adjWasRunning,
    openAdjust,
    handleClockTap,
    nudgeAdjust,
    onAdjText,
    closeAdjust,
    stats,
    speakerEvents,
    changePeriod,
    adjustClock,
    openGoalWizard,
    confirmGoal,
    openPenaltyWizard,
    confirmPenalty,
    addShotOnSide,
    removeShotOnSide,
    eventLabel,
    resolvedShotTeam,
    shotsAgainstSide,
    chooseRole,
    timeoutsUsed,
    timeoutLabel,
    requestTimeout,
    changeGoalie,
    undoLastEvent,
    clearPenaltyEarly,
    syncDemoToSif,
    resetDemo,
    assignToGoalieSlot,
    assignToLineSlot,
    toggleLockLineup,
    startEditEvent,
    saveEditEvent,
    deleteEvent,
    goalieLabel,
  };
}

export type MatchApp = ReturnType<typeof useMatchApp>;
