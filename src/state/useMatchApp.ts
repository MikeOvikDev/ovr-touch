import { useEffect, useMemo, useReducer, useRef, useState } from "react";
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
import { matchReducer } from "../reducer";
import { loadMatch, newEventId, nowHHMM, saveState, shuffledList, tabForRole } from "../storage";
import type { CueKey, DemoState, MusicState, PauseState, TabKey } from "../types";

export function useMatchApp() {
  const theme = useGrokTheme();
  const [boot] = useState(() => loadMatch());
  const [state, dispatch] = useReducer(matchReducer, boot.state);
  const stateRef = useRef(state);
  const persistRef = useRef(boot.persist);
  const [tab, setTab] = useState<TabKey>(() => tabForRole(boot.state.role));
  const [clockRunning, setClockRunning] = useState<boolean>(false);
  const loadError = boot.error;

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const music: MusicState = state.music ?? DEFAULT_MUSIC;
  const pendingCueRef = useRef<CueKey | null>(null);
  const prevRunRef = useRef<boolean>(false);

  const lengths: PeriodLengths = periodLengthsFromState(state);
  const periodLen = lengths.periodLen;
  const otLen = lengths.otLen;
  const clockMode: "down" | "up" = state.clockMode ?? "down";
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
    dispatch({ type: "start_match", event: noteEvent(stateRef.current, "Match startad") });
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
      synced: true,
    };
    dispatch({ type: "commit_clock", toSec: to, event: ev });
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
    if (!clockRunning) return;
    const id = window.setInterval(() => {
      dispatch({ type: "clock_tick" });
    }, 1000);
    return () => window.clearInterval(id);
  }, [clockRunning]);

  useEffect(() => {
    if (clockRunning && state.clockSec <= 0) {
      setClockRunning(false);
    }
  }, [clockRunning, state.clockSec]);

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
    setClockRunning(false);
    dispatch({ type: "change_period", period: p });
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
    setGoalGs(computeGameSituation(team, state.activePenalties));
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
    if (ev.type === "shot") return formatSpeakerText({ ...ev, team: resolvedShotTeam(ev) });
    return formatSpeakerText(ev);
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

  function undoLastEvent(): void {
    if (state.events.length === 0 || state.signedAt) return;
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
    const fresh = makeInitialState();
    dispatch({ type: "reset" });
    persistRef.current = true;
    saveState(fresh);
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
    dispatch({ type: "delete_event", id });
    if (editingId === id) setEditingId(null);
  }

  function goalieLabel(no: number): string {
    return no === 0 ? "Tom kasse" : "#" + no;
  }

  const inMatch = phase === "match";
  const clockBarBg = clockRunning ? "#0b7a3e" : "#b42318";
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
