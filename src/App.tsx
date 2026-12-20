import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ChangeEvent,
} from "react";
import { useGrokTheme } from "./theme";
import {
  ROLES,
  SIDE_LABELS,
  TEAM_NAMES,
  attackingTeam,
  defendingTeam,
  homeDefendsSide,
  oppositeSide,
  sideForRole,
  type RoleKey,
  type SideKey,
} from "./matchLogic";

type TeamKey = "home" | "away";
type TabKey = "intro" | "match" | "lineup" | "log" | "speaker" | "music" | "box";
type PeriodKey = "P1" | "P2" | "P3" | "OT";
type Position = "MV" | "VB" | "HB" | "C" | "VF" | "HF";

interface Player {
  no: number;
  pos: Position;
}

interface LineupSlots {
  goalie: number | null;
  lines: (number | null)[][];
}

interface ActivePenalty {
  id: string;
  eventId: string;
  team: TeamKey;
  playerNo: number;
  minutes: number;
  offence: string;
  remainingSec: number;
  countsShorthanded: boolean;
}

interface MatchEvent {
  id: string;
  type: "goal" | "penalty" | "shot" | "timeout" | "goalie" | "clock" | "pause";
  team: TeamKey;
  period: PeriodKey;
  timeStr: string;
  playerNo?: number;
  assist1?: number | null;
  assist2?: number | null;
  gs?: string;
  eng?: boolean;
  plusLine?: number;
  minusLine?: number;
  minutes?: number;
  offence?: string;
  fromSec?: number;
  prevGoalie?: number;
  note?: string;
  toSec?: number;
  penSnapshot?: ActivePenalty[];
  side?: SideKey;
  synced: boolean;
}

interface DemoState {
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

const TRACKS = [
  "Låt 1 – Uppvärmning",
  "Låt 2 – Pausmusik",
  "Låt 3 – Periodslut",
  "Låt 4 – Timeout-trumma",
  "Låt 5 – Målfanfar Hemma",
  "Låt 6 – Mål Borta (kort)",
  "Låt 7 – Utvisning",
  "Låt 8 – Publiken upp",
];
type CueKey = "paus" | "periodslut" | "timeout" | "malHemma" | "malBorta" | "utvisning";
const CUE_LABELS: Record<CueKey, string> = {
  paus: "Klocka stoppad (paus)",
  periodslut: "Periodslut",
  timeout: "Timeout",
  malHemma: "Mål Hemma",
  malBorta: "Mål Borta",
  utvisning: "Utvisning",
};
interface MusicState {
  auto: boolean;
  playing: number | null;
  map: Record<CueKey, number>;
  cueLabel?: string;
}
const DEFAULT_MUSIC: MusicState = {
  auto: true,
  playing: null,
  map: { paus: 1, periodslut: 2, timeout: 3, malHemma: 4, malBorta: 5, utvisning: 6 },
};

interface PauseState {
  active: boolean;
  remaining: number;
  length: number;
  mode: "random" | "selected";
  selected: number[];
  shuffle: boolean;
  order: number[];
}
const DEFAULT_PAUSE: PauseState = {
  active: false,
  remaining: 900,
  length: 900,
  mode: "random",
  selected: [1, 7],
  shuffle: false,
  order: [],
};
const PAUSE_TRACK_SEC = 180;

function shuffledList(a: number[]): number[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = b[i];
    b[i] = b[j];
    b[j] = t;
  }
  return b;
}

function parseMmSs(v: string): number | null {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(v.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

const STORAGE_KEY = "ovr_touch_demo_v1";

const HOME_ROSTER: Player[] = [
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

const AWAY_ROSTER: Player[] = [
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

const SLOT_LABELS = ["VB", "HB", "VF", "C", "HF"];

const OFFENCES = [
  "Hakning",
  "Slashing",
  "Tripping",
  "Roughing",
  "Interference",
  "Too many men",
  "Boarding",
  "High sticking",
];

const PENALTY_MINUTES = [
  { min: 2, label: "2 min", sh: true },
  { min: 5, label: "5 min", sh: true },
  { min: 10, label: "10 min", sh: false },
  { min: 20, label: "20 min GM", sh: false },
];

let PERIOD_LEN = 20 * 60;
let OT_LEN = 5 * 60;
function periodLengthSec(p: PeriodKey): number {
  return p === "OT" ? OT_LEN : PERIOD_LEN;
}

function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

function elapsedTimeStr(period: PeriodKey, remainingSec: number): string {
  const total = periodLengthSec(period);
  const elapsed = Math.max(0, total - remainingSec);
  return formatClock(elapsed);
}

function nowHHMM(): string {
  return new Date().toTimeString().slice(0, 5);
}

function makeInitialState(): DemoState {
  return {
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
  };
}

function loadState(): DemoState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return makeInitialState();
    const parsed = JSON.parse(raw) as DemoState;
    if (!parsed || typeof parsed.clockSec !== "number" || !Array.isArray(parsed.events)) {
      return makeInitialState();
    }
    return {
      ...parsed,
      clockMode: parsed.clockMode ?? "down",
      homeDefendsP1: parsed.homeDefendsP1 ?? "sekretariat",
      otHomeDefends: parsed.otHomeDefends ?? null,
      sidesOk: parsed.sidesOk ?? false,
      role: parsed.role ?? null,
    };
  } catch {
    return makeInitialState();
  }
}

function visibleTabs(role?: RoleKey | null): { id: TabKey; label: string }[] {
  if (role === "tidtagare") {
    return [
      { id: "match", label: "Klocka" },
      { id: "music", label: "Inställn." },
    ];
  }
  if (role === "speaker") {
    return [
      { id: "speaker", label: "Speaker" },
      { id: "music", label: "Inställn." },
    ];
  }
  if (role === "boxSekretariat" || role === "boxBortre") {
    return [{ id: "box", label: "Bås" }];
  }
  return [
    { id: "match", label: "Match" },
    { id: "lineup", label: "Lag" },
    { id: "log", label: "Logg" },
    { id: "music", label: "Inställn." },
  ];
}

function tabForRole(role?: RoleKey | null): TabKey {
  if (!role) return "intro";
  if (role === "speaker") return "speaker";
  if (role === "boxSekretariat" || role === "boxBortre") return "box";
  return "match";
}

function saveState(state: DemoState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Fallback: in-memory only
  }
}

function computeGameSituation(scoringTeam: TeamKey, penalties: ActivePenalty[]): string {
  const homeSh = Math.min(2, penalties.filter((p) => p.team === "home" && p.countsShorthanded).length);
  const awaySh = Math.min(2, penalties.filter((p) => p.team === "away" && p.countsShorthanded).length);
  const homeSkaters = 5 - homeSh;
  const awaySkaters = 5 - awaySh;
  const diff = scoringTeam === "home" ? homeSkaters - awaySkaters : awaySkaters - homeSkaters;
  if (diff === 0) return "EQ";
  if (diff === 1) return "PP1";
  if (diff >= 2) return "PP2";
  if (diff === -1) return "SH1";
  return "SH2";
}

function formatSpeakerText(ev: MatchEvent): string {
  const team = TEAM_NAMES[ev.team];
  if (ev.type === "goal") {
    const assists =
      ev.assist1 && ev.assist2
        ? ", assist " + ev.assist1 + " och " + ev.assist2
        : ev.assist1
          ? ", assist " + ev.assist1
          : ", utan assist";
    const gs = ev.gs && ev.gs !== "EQ" ? " (" + ev.gs + ")" : "";
    const eng = ev.eng ? " i tom bur" : "";
    return "Mål för " + team + " av nummer " + (ev.playerNo ?? "?") + assists + ", tid " + ev.timeStr + gs + eng + ".";
  }
  if (ev.type === "penalty") {
    const who = ev.playerNo === 0 ? "lagstraff" : "nummer " + (ev.playerNo ?? "?");
    return "Utvisning " + team + ", " + who + ", " + (ev.minutes ?? 2) + " minuter för " + (ev.offence ?? "förseelse") + ", tid " + ev.timeStr + ".";
  }
  if (ev.type === "pause") {
    return ev.note ?? "Paus";
  }
  if (ev.type === "clock") {
    return "Klocka justerad (speltid) " + elapsedTimeStr(ev.period, ev.fromSec ?? 0) + " → " + elapsedTimeStr(ev.period, ev.toSec ?? 0) + ".";
  }
  if (ev.type === "timeout") {
    return "Timeout " + team + ", " + ev.period + " speltid " + ev.timeStr + ".";
  }
  if (ev.type === "goalie") {
    if (ev.playerNo === 0) return team + " tar ut målvakten (tom kasse), " + ev.period + " " + ev.timeStr + ".";
    if (!ev.prevGoalie) return "MV-byte " + team + ": nr " + ev.playerNo + " in i mål, " + ev.period + " " + ev.timeStr + ".";
    return "MV-byte " + team + ": nr " + ev.prevGoalie + " ut, nr " + ev.playerNo + " in, " + ev.period + " " + ev.timeStr + ".";
  }
  return "Skott på mål av " + team + ", tid " + ev.timeStr + ".";
}

export default function App() {
  const theme = useGrokTheme();
  const [state, setState] = useState<DemoState>(() => loadState());
  const [tab, setTab] = useState<TabKey>(() => tabForRole(loadState().role));
  const [clockRunning, setClockRunning] = useState<boolean>(false);

  // Goal wizard state
  const music: MusicState = state.music ?? DEFAULT_MUSIC;
  const pendingCueRef = useRef<CueKey | null>(null);
  const prevRunRef = useRef<boolean>(false);

  function setMusic(patch: Partial<MusicState>): void {
    setState((prev) => ({ ...prev, music: { ...(prev.music ?? DEFAULT_MUSIC), ...patch } }));
  }

  function cue(k: CueKey): void {
    setState((prev) => {
      const m = prev.music ?? DEFAULT_MUSIC;
      if (!m.auto) return prev;
      return { ...prev, music: { ...m, playing: m.map[k], cueLabel: CUE_LABELS[k] } };
    });
  }

  function cueOnStop(k: CueKey): void {
    if (clockRunning) pendingCueRef.current = k;
    else cue(k);
  }

  useEffect(() => {
    if (prevRunRef.current === clockRunning) return;
    prevRunRef.current = clockRunning;
    if (clockRunning) {
      pendingCueRef.current = null;
      endPause("Paus avslutad – klockan startade");
      setState((prev) => {
        const m = prev.music ?? DEFAULT_MUSIC;
        if (!m.auto) return prev;
        return { ...prev, music: { ...m, playing: null, cueLabel: "Tystnade vid klockstart" } };
      });
    } else {
      if (state.clockSec <= 0 && !pendingCueRef.current) {
        startPause();
      } else {
        const k = pendingCueRef.current ?? (state.clockSec <= 0 ? "periodslut" : "paus");
        pendingCueRef.current = null;
        cue(k);
      }
    }
    // eslint-disable-next-line
  }, [clockRunning]);

  const pause: PauseState = state.pause ?? DEFAULT_PAUSE;
  const [pauseText, setPauseText] = useState<string>("");
  const [pauseLenText, setPauseLenText] = useState<string>("");

  function logNote(prev: DemoState, note: string): MatchEvent[] {
    const ev: MatchEvent = {
      id: "ev_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      type: "pause",
      team: "home",
      period: prev.period,
      timeStr: elapsedTimeStr(prev.period, prev.clockSec),
      note,
      synced: true,
    };
    return [ev, ...prev.events];
  }

  function setPause(patch: Partial<PauseState>): void {
    setState((prev) => ({ ...prev, pause: { ...(prev.pause ?? DEFAULT_PAUSE), ...patch } }));
  }

  function startPause(): void {
    setState((prev) => {
      const p = prev.pause ?? DEFAULT_PAUSE;
      const base = p.mode === "random" ? TRACKS.map((_, i) => i) : p.selected.length > 0 ? p.selected : [1];
      const order = p.mode === "random" || p.shuffle ? shuffledList(base) : base;
      const m = prev.music ?? DEFAULT_MUSIC;
      return {
        ...prev,
        pause: { ...p, active: true, remaining: p.length, order },
        music: { ...m, playing: order[0], cueLabel: "Pausmusik" },
        events: logNote(prev, "Paus startad (" + formatClock(p.length) + ")"),
      };
    });
  }

  function endPause(note: string): void {
    setState((prev) => {
      const p = prev.pause ?? DEFAULT_PAUSE;
      if (!p.active) return prev;
      const m = prev.music ?? DEFAULT_MUSIC;
      return { ...prev, pause: { ...p, active: false }, music: { ...m, playing: null, cueLabel: note }, events: logNote(prev, note) };
    });
  }

  function adjustPause(d: number): void {
    setState((prev) => {
      const p = prev.pause ?? DEFAULT_PAUSE;
      return { ...prev, pause: { ...p, remaining: Math.max(0, Math.min(5999, p.remaining + d)) } };
    });
  }

  useEffect(() => {
    if (!pause.active) return;
    const id = window.setInterval(() => {
      setState((prev) => {
        const p = prev.pause ?? DEFAULT_PAUSE;
        if (!p.active) return prev;
        const rem = p.remaining - 1;
        const m = prev.music ?? DEFAULT_MUSIC;
        if (rem <= 0) {
          return {
            ...prev,
            pause: { ...p, active: false, remaining: 0 },
            music: { ...m, playing: null, cueLabel: "Paus slut" },
            events: logNote(prev, "Paus slut"),
          };
        }
        const played = Math.max(0, p.length - rem);
        const order = p.order.length > 0 ? p.order : [1];
        const switchNow = played > 0 && played % PAUSE_TRACK_SEC === 0;
        return {
          ...prev,
          pause: { ...p, remaining: rem },
          music: switchNow ? { ...m, playing: order[Math.floor(played / PAUSE_TRACK_SEC) % order.length] } : m,
        };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pause.active]);

  PERIOD_LEN = state.periodLen ?? 20 * 60;
  OT_LEN = state.otLen ?? 5 * 60;
  const numPeriods: 2 | 3 = state.numPeriods ?? 3;
  const phase = state.phase ?? "prep";
  const officials = state.officials ?? ["Domare 1", "Domare 2", "Linjedomare 1", "Linjedomare 2"];
  const approve = state.approve ?? { home: false, away: false };
  const signed = !!state.signedAt;
  const [bankidPending, setBankidPending] = useState<boolean>(false);
  const [periodLenText, setPeriodLenText] = useState<string>("");
  const [otLenText, setOtLenText] = useState<string>("");
  const [pauseLenText2, setPauseLenText2] = useState<string>("");

  function patchState(patch: Partial<DemoState>): void {
    setState((prev) => ({ ...prev, ...patch }));
  }

  function savePeriodLen(): void {
    const v = parseMmSs(periodLenText);
    if (v === null || v <= 0) return;
    setState((prev) => {
      const oldLen = prev.periodLen ?? 20 * 60;
      let clockSec = prev.clockSec;
      if (prev.period !== "OT") clockSec = prev.clockSec === oldLen ? v : Math.min(prev.clockSec, v);
      return { ...prev, periodLen: v, clockSec };
    });
    setPeriodLenText("");
  }

  function saveOtLen(): void {
    const v = parseMmSs(otLenText);
    if (v === null || v <= 0) return;
    setState((prev) => {
      const oldLen = prev.otLen ?? 5 * 60;
      let clockSec = prev.clockSec;
      if (prev.period === "OT") clockSec = prev.clockSec === oldLen ? v : Math.min(prev.clockSec, v);
      return { ...prev, otLen: v, clockSec };
    });
    setOtLenText("");
  }

  function startMatch(): void {
    setClockRunning(false);
    setState((prev) => ({
      ...prev,
      phase: "match",
      period: "P1",
      clockSec: prev.periodLen ?? 20 * 60,
      events: logNote(prev, "Match startad"),
      otHomeDefends: null,
    }));
    setTab(tabForRole(state.role));
  }

  function goToEnd(): void {
    setClockRunning(false);
    setState((prev) => ({ ...prev, phase: "end", events: logNote(prev, "Match avslutad – protokoll öppnat") }));
    setTab("match");
  }

  function signBankId(): void {
    setBankidPending(true);
    window.setTimeout(() => {
      setBankidPending(false);
      setState((prev) => ({ ...prev, signedAt: nowHHMM(), events: logNote(prev, "Protokoll signerat av domare (BankID, demo)") }));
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

  // Penalty wizard state
  const [penTeam, setPenTeam] = useState<TeamKey | null>(null);
  const [penPlayer, setPenPlayer] = useState<number | null>(null);
  const [penMin, setPenMin] = useState<number>(2);
  const [penOffence, setPenOffence] = useState<string>("Hakning");
  const [penTime, setPenTime] = useState<string>("00:00");

  // Lineup editor state
  const [lineupTeam, setLineupTeam] = useState<TeamKey>("home");
  const [selectedRosterNo, setSelectedRosterNo] = useState<number | null>(null);

  // Log edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTime, setEditTime] = useState<string>("");
  const [editPlayer, setEditPlayer] = useState<string>("");
  const [editA1, setEditA1] = useState<string>("");
  const [editA2, setEditA2] = useState<string>("");
  const [editOffence, setEditOffence] = useState<string>("");

  // Clock adjust sheet
  const [adjOpen, setAdjOpen] = useState<boolean>(false);
  const [adjSec, setAdjSec] = useState<number>(0);
  const [adjText, setAdjText] = useState<string>("");
  const [adjErr, setAdjErr] = useState<string>("");
  const [adjWasRunning, setAdjWasRunning] = useState<boolean>(false);
  const lastTapRef = useRef<number>(0);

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
    saveState(state);
  }, [state]);

  useEffect(() => {
    if (!clockRunning) return;
    const id = window.setInterval(() => {
      setState((prev) => {
        if (prev.clockSec <= 0) {
          return prev;
        }
        const nextClock = prev.clockSec - 1;
        const nextPenalties = prev.activePenalties
          .map((p) => ({ ...p, remainingSec: p.remainingSec - 1 }))
          .filter((p) => p.remainingSec > 0);
        return {
          ...prev,
          clockSec: nextClock,
          activePenalties: nextPenalties,
        };
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [clockRunning]);

  useEffect(() => {
    if (clockRunning && state.clockSec <= 0) {
      setClockRunning(false);
    }
  }, [clockRunning, state.clockSec]);

  const homeDefendsP1: SideKey = state.homeDefendsP1 ?? "sekretariat";
  const otHomeDefends = state.otHomeDefends ?? null;

  function resolvedShotTeam(ev: MatchEvent): TeamKey {
    if (ev.type === "goal") return ev.team;
    if (ev.side) {
      return attackingTeam(ev.side, ev.period, homeDefendsP1, state.numPeriods ?? 3, otHomeDefends);
    }
    return ev.team;
  }

  const stats = useMemo(() => {
    let homeGoals = 0;
    let awayGoals = 0;
    let homeShots = 0;
    let awayShots = 0;
    const shotsByPeriod: Record<PeriodKey, { home: number; away: number }> = {
      P1: { home: 0, away: 0 },
      P2: { home: 0, away: 0 },
      P3: { home: 0, away: 0 },
      OT: { home: 0, away: 0 },
    };
    const periods = state.numPeriods ?? 3;
    const p1Side = state.homeDefendsP1 ?? "sekretariat";
    const otSide = state.otHomeDefends ?? null;
    for (const ev of state.events) {
      if (ev.type === "goal") {
        if (ev.team === "home") {
          homeGoals += 1;
          homeShots += 1;
          shotsByPeriod[ev.period].home += 1;
        } else {
          awayGoals += 1;
          awayShots += 1;
          shotsByPeriod[ev.period].away += 1;
        }
      } else if (ev.type === "shot") {
        const team = ev.side ? attackingTeam(ev.side, ev.period, p1Side, periods, otSide) : ev.team;
        if (team === "home") {
          homeShots += 1;
          shotsByPeriod[ev.period].home += 1;
        } else {
          awayShots += 1;
          shotsByPeriod[ev.period].away += 1;
        }
      }
    }
    const unsyncedCount = state.events.filter((e) => !e.synced).length;
    return { homeGoals, awayGoals, homeShots, awayShots, shotsByPeriod, unsyncedCount };
  }, [state.events, state.homeDefendsP1, state.numPeriods, state.otHomeDefends]);

  const speakerEvents = useMemo(
    () => state.events.filter((e) => e.type !== "shot" && e.type !== "clock"),
    [state.events]
  );

  function changePeriod(p: PeriodKey): void {
    setClockRunning(false);
    setState((prev) => ({
      ...prev,
      period: p,
      clockSec: periodLengthSec(p),
    }));
  }

  function commitClock(newSec: number): void {
    setState((prev) => {
      const maxSec = periodLengthSec(prev.period);
      const to = Math.max(0, Math.min(maxSec, newSec));
      if (to === prev.clockSec) return prev;
      const delta = prev.clockSec - to;
      const nextPens = prev.activePenalties
        .map((p) => ({ ...p, remainingSec: Math.min(p.minutes * 60, p.remainingSec - delta) }))
        .filter((p) => p.remainingSec > 0);
      const ev: MatchEvent = {
        id: "ev_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        type: "clock",
        team: "home",
        period: prev.period,
        timeStr: elapsedTimeStr(prev.period, to),
        fromSec: prev.clockSec,
        toSec: to,
        penSnapshot: prev.activePenalties,
        synced: true,
      };
      return { ...prev, clockSec: to, activePenalties: nextPens, events: [ev, ...prev.events] };
    });
  }

  // Internt: clockSec = återstående tid i perioden. Speltid = periodlängd − clockSec.
  const clockMode: "down" | "up" = state.clockMode ?? "down";
  function dispSec(internal: number): number {
    return clockMode === "down" ? internal : periodLengthSec(state.period) - internal;
  }
  function fromDisp(shown: number): number {
    return clockMode === "down" ? shown : periodLengthSec(state.period) - shown;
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
    const ev: MatchEvent = {
      id: "ev_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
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
      side: homeDefendsSide(
        state.period,
        homeDefendsP1,
        state.numPeriods ?? 3,
        otHomeDefends
      ) === "sekretariat"
        ? (goalTeam === "home" ? "bortre" : "sekretariat")
        : (goalTeam === "home" ? "sekretariat" : "bortre"),
      synced: !state.offlineSim,
    };
    setState((prev) => ({
      ...prev,
      events: [ev, ...prev.events],
      lastSyncText: prev.offlineSim
        ? "Offline-kö (väntar på nät)"
        : "Synkad (demo) kl. " + nowHHMM(),
    }));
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
    const evId = "ev_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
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
    setState((prev) => ({
      ...prev,
      events: [ev, ...prev.events],
      activePenalties: [...prev.activePenalties, activePen],
      lastSyncText: prev.offlineSim
        ? "Offline-kö (väntar på nät)"
        : "Synkad (demo) kl. " + nowHHMM(),
    }));
    setPenTeam(null);
  }

  function addShotOnSide(side: SideKey): void {
    const team = attackingTeam(side, state.period, homeDefendsP1, state.numPeriods ?? 3, otHomeDefends);
    const ev: MatchEvent = {
      id: "ev_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      type: "shot",
      team,
      side,
      period: state.period,
      timeStr: elapsedTimeStr(state.period, state.clockSec),
      synced: !state.offlineSim,
    };
    setState((prev) => ({
      ...prev,
      events: [ev, ...prev.events],
      lastSyncText: prev.offlineSim ? "Offline-kö (väntar på nät)" : "Synkad (demo) kl. " + nowHHMM(),
    }));
  }

  function removeShotOnSide(side: SideKey): void {
    setState((prev) => {
      const idx = prev.events.findIndex((e) => e.type === "shot" && e.side === side && e.period === prev.period);
      if (idx === -1) return prev;
      return { ...prev, events: prev.events.filter((_, i) => i !== idx) };
    });
  }

  function eventLabel(ev: MatchEvent): string {
    if (ev.type === "shot") return formatSpeakerText({ ...ev, team: resolvedShotTeam(ev) });
    return formatSpeakerText(ev);
  }

  function shotsAgainstSide(side: SideKey, period?: PeriodKey): number {
    return state.events.filter((e) => {
      if (e.type !== "shot" && e.type !== "goal") return false;
      if (period && e.period !== period) return false;
      if (e.side) return e.side === side;
      if (e.type !== "goal") return false;
      const defended = homeDefendsSide(e.period, homeDefendsP1, state.numPeriods ?? 3, otHomeDefends);
      const attacked = e.team === "home" ? oppositeSide(defended) : defended;
      return attacked === side;
    }).length;
  }

  function chooseRole(role: RoleKey): void {
    setState((prev) => ({ ...prev, role }));
    setTab(tabForRole(role));
  }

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
      id: "ev_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      type: "timeout",
      team,
      period: state.period,
      timeStr: elapsedTimeStr(state.period, state.clockSec),
      synced: !state.offlineSim,
    };
    setState((prev) => ({
      ...prev,
      events: [ev, ...prev.events],
      lastSyncText: prev.offlineSim ? "Offline-kö (väntar på nät)" : "Synkad (demo) kl. " + nowHHMM(),
    }));
  }

  function changeGoalie(team: TeamKey, inNo: number): void {
    const prevNo = team === "home" ? state.homeGoalie : state.awayGoalie;
    setMvTeam(null);
    if (inNo === prevNo) return;
    const ev: MatchEvent = {
      id: "ev_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      type: "goalie",
      team,
      period: state.period,
      timeStr: elapsedTimeStr(state.period, state.clockSec),
      playerNo: inNo,
      prevGoalie: prevNo,
      synced: !state.offlineSim,
    };
    setState((prev) => ({
      ...prev,
      homeGoalie: team === "home" ? inNo : prev.homeGoalie,
      awayGoalie: team === "away" ? inNo : prev.awayGoalie,
      events: [ev, ...prev.events],
      lastSyncText: prev.offlineSim ? "Offline-kö (väntar på nät)" : "Synkad (demo) kl. " + nowHHMM(),
    }));
  }

  function undoLastEvent(): void {
    if (state.events.length === 0 || state.signedAt) return;
    const latest = state.events[0];
    setState((prev) => {
      if (latest.type === "goalie") {
        return {
          ...prev,
          events: prev.events.slice(1),
          homeGoalie: latest.team === "home" ? latest.prevGoalie ?? prev.homeGoalie : prev.homeGoalie,
          awayGoalie: latest.team === "away" ? latest.prevGoalie ?? prev.awayGoalie : prev.awayGoalie,
        };
      }
      if (latest.type === "clock") {
        return {
          ...prev,
          events: prev.events.slice(1),
          clockSec: latest.fromSec ?? prev.clockSec,
          activePenalties: latest.penSnapshot ?? prev.activePenalties,
        };
      }
      return {
        ...prev,
        events: prev.events.slice(1),
        activePenalties: prev.activePenalties.filter((p) => p.eventId !== latest.id),
      };
    });
  }

  function clearPenaltyEarly(penId: string): void {
    setState((prev) => ({
      ...prev,
      activePenalties: prev.activePenalties.filter((p) => p.id !== penId),
    }));
  }

  function syncDemoToSif(): void {
    if (!state.signedAt) {
      setState((prev) => ({ ...prev, lastSyncText: "Protokollet måste signeras av domaren först (demo)" }));
      return;
    }
    if (state.offlineSim) {
      setState((prev) => ({
        ...prev,
        lastSyncText: "Offline-läge på: " + stats.unsyncedCount + " händelser kvar i kö",
      }));
      return;
    }
    setState((prev) => ({
      ...prev,
      events: prev.events.map((e) => ({ ...e, synced: true })),
      lastSyncText: "Synkad (demo) kl. " + nowHHMM(),
    }));
  }

  function resetDemo(): void {
    setClockRunning(false);
    setGoalTeam(null);
    setPenTeam(null);
    setEditingId(null);
    const fresh = makeInitialState();
    setState(fresh);
    saveState(fresh);
    setTab("intro");
  }

  function assignToGoalieSlot(): void {
    if (selectedRosterNo === null) return;
    const locked = lineupTeam === "home" ? state.homeLocked : state.awayLocked;
    if (locked) return;
    setState((prev) => {
      if (lineupTeam === "home") {
        return {
          ...prev,
          homeLineup: { ...prev.homeLineup, goalie: selectedRosterNo },
          homeGoalie: selectedRosterNo,
        };
      }
      return {
        ...prev,
        awayLineup: { ...prev.awayLineup, goalie: selectedRosterNo },
        awayGoalie: selectedRosterNo,
      };
    });
    setSelectedRosterNo(null);
  }

  function assignToLineSlot(lineIdx: number, slotIdx: number): void {
    if (selectedRosterNo === null) return;
    const locked = lineupTeam === "home" ? state.homeLocked : state.awayLocked;
    if (locked) return;
    setState((prev) => {
      const target = lineupTeam === "home" ? prev.homeLineup : prev.awayLineup;
      const cleaned = target.lines.map((row) =>
        row.map((cell) => (cell === selectedRosterNo ? null : cell))
      );
      cleaned[lineIdx][slotIdx] = selectedRosterNo;
      const updated: LineupSlots = { ...target, lines: cleaned };
      return lineupTeam === "home"
        ? { ...prev, homeLineup: updated }
        : { ...prev, awayLineup: updated };
    });
    setSelectedRosterNo(null);
  }

  function toggleLockLineup(): void {
    setSelectedRosterNo(null);
    setState((prev) =>
      lineupTeam === "home"
        ? { ...prev, homeLocked: !prev.homeLocked }
        : { ...prev, awayLocked: !prev.awayLocked }
    );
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
    setState((prev) => ({
      ...prev,
      events: prev.events.map((ev) => {
        if (ev.id !== id) return ev;
        const pNo = editPlayer.trim() === "" ? ev.playerNo : Number(editPlayer);
        const a1 = editA1.trim() === "" ? null : Number(editA1);
        const a2 = editA2.trim() === "" ? null : Number(editA2);
        return {
          ...ev,
          timeStr: editTime.trim() || ev.timeStr,
          playerNo: Number.isFinite(pNo) ? pNo : ev.playerNo,
          assist1: ev.type === "goal" ? (Number.isFinite(a1) ? a1 : null) : ev.assist1,
          assist2: ev.type === "goal" ? (Number.isFinite(a2) ? a2 : null) : ev.assist2,
          offence: ev.type === "penalty" ? editOffence || ev.offence : ev.offence,
          synced: !prev.offlineSim,
        };
      }),
    }));
    setEditingId(null);
  }

  function deleteEvent(id: string): void {
    if (state.signedAt) return;
    setState((prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== id),
      activePenalties: prev.activePenalties.filter((p) => p.eventId !== id),
    }));
    if (editingId === id) setEditingId(null);
  }

  const inMatch = phase === "match";
  const clockBarBg = clockRunning ? "#0b7a3e" : "#b42318";
  const shellStyle: CSSProperties = {
    background: theme.bg.base,
    color: theme.text.primary,
    fontFamily: theme.font.family,
    minHeight: "100dvh",
    paddingTop: inMatch ? 0 : "max(12px, env(safe-area-inset-top))",
    paddingRight: "max(12px, env(safe-area-inset-right))",
    paddingBottom: "max(32px, env(safe-area-inset-bottom))",
    paddingLeft: "max(12px, env(safe-area-inset-left))",
    boxSizing: "border-box",
  };

  const phoneStyle: CSSProperties = {
    maxWidth: 460,
    margin: "0 auto",
    display: "flex",
    flexDirection: "column",
    gap: 12,
  };

  const cardStyle: CSSProperties = {
    background: theme.bg.elevated,
    border: "1px solid " + theme.border.default,
    borderRadius: theme.radius.xl,
    padding: 14,
  };

  const btnBase: CSSProperties = {
    minHeight: 56,
    borderRadius: theme.radius.lg,
    border: "1px solid " + theme.border.strong,
    background: theme.bg.subtle,
    color: theme.text.primary,
    fontSize: 16,
    fontWeight: 600,
    cursor: "pointer",
    padding: "10px 12px",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    textAlign: "center",
    userSelect: "none",
  };

  const homeAccent = theme.dataviz.categorical[0];
  const timeoutsUsed: Record<TeamKey, number> = {
    home: state.events.filter((e) => e.type === "timeout" && e.team === "home").length,
    away: state.events.filter((e) => e.type === "timeout" && e.team === "away").length,
  };
  function goalieLabel(no: number): string {
    return no === 0 ? "Tom kasse" : "#" + no;
  }
  const awayAccent = theme.dataviz.categorical[1];

  const rosterForGoal = goalTeam === "away" ? AWAY_ROSTER : HOME_ROSTER;
  const rosterForPen = penTeam === "away" ? AWAY_ROSTER : HOME_ROSTER;
  const currentLineupRoster = lineupTeam === "home" ? HOME_ROSTER : AWAY_ROSTER;
  const currentLineup = lineupTeam === "home" ? state.homeLineup : state.awayLineup;
  const currentLocked = lineupTeam === "home" ? state.homeLocked : state.awayLocked;

  return (
    <div style={shellStyle}>
      {inMatch && (
        <div
          role="status"
          aria-live="polite"
          aria-label={(clockRunning ? "Klockan går" : "Klockan står") + ", " + state.period + " " + formatClock(dispSec(state.clockSec))}
          style={{
            position: "sticky",
            top: 0,
            zIndex: 30,
            marginLeft: "calc(-1 * max(12px, env(safe-area-inset-left)))",
            marginRight: "calc(-1 * max(12px, env(safe-area-inset-right)))",
            marginBottom: 12,
            paddingTop: "max(10px, env(safe-area-inset-top))",
            paddingBottom: 10,
            paddingLeft: "max(14px, env(safe-area-inset-left))",
            paddingRight: "max(14px, env(safe-area-inset-right))",
            background: clockBarBg,
            color: "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            boxSizing: "border-box",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <span
              aria-hidden="true"
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                border: "2px solid #ffffff",
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 18,
                fontWeight: 700,
                flex: "0 0 auto",
              }}
            >
              {clockRunning ? "▶" : "■"}
            </span>
            <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: "0.01em", lineHeight: 1.1 }}>
              {clockRunning ? "Klockan går" : "Klockan står"}
            </span>
          </div>
          <div style={{ textAlign: "right", flex: "0 0 auto" }}>
            <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.04em" }}>{state.period}</div>
            <div style={{ fontSize: 28, fontWeight: 800, fontFamily: theme.font.mono, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>
              {formatClock(dispSec(state.clockSec))}
            </div>
          </div>
        </div>
      )}
      <div style={phoneStyle}>
        {/* Top Demo Header */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            padding: "4px 2px",
          }}
        >
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.01em" }}>
              OVR Touch — Mobilprototyp
            </div>
            <div style={{ fontSize: 12, color: theme.text.secondary }}>
              DEMO · Fiktiva lag · Ingen koppling till SIF
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setTab("intro")}
              style={{
                minHeight: 40,
                padding: "6px 12px",
                borderRadius: theme.radius.md,
                border: "1px solid " + theme.border.default,
                background: theme.bg.subtle,
                color: theme.text.secondary,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Roller
            </button>
            <button
              type="button"
              onClick={resetDemo}
              style={{
                minHeight: 40,
                padding: "6px 12px",
                borderRadius: theme.radius.md,
                border: "1px solid " + theme.border.default,
                background: theme.bg.subtle,
                color: theme.text.secondary,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Nollställ demo
            </button>
          </div>
        </div>

        {tab === "intro" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={cardStyle}>
              <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 6 }}>Kom igång</div>
              <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.45 }}>
                Välj din roll vid matchen. Då öppnas rätt vy. Du kan byta roll när som helst via Roller högst upp.
              </div>
            </div>
            {ROLES.map((role) => (
              <div key={role.id} style={cardStyle}>
                <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>{role.title}</div>
                <div style={{ fontSize: 14, lineHeight: 1.45, marginBottom: 8 }}>{role.body}</div>
                <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.4, marginBottom: 10 }}>{role.inApp}</div>
                <button
                  type="button"
                  onClick={() => chooseRole(role.id)}
                  style={{ ...btnBase, width: "100%", background: theme.fill.primary, color: theme.text.onPrimary, border: "none" }}
                >
                  Jag är {role.title}
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Navigation Tabs */}
        {tab !== "intro" && (
        <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(" + visibleTabs(state.role).length + ", 1fr)", gap: 4 }}>
          {visibleTabs(state.role).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                style={{
                  minHeight: 52,
                  borderRadius: theme.radius.lg,
                  border: active
                    ? "2px solid " + theme.text.primary
                    : "1px solid " + theme.border.default,
                  background: active ? theme.fill.primary : theme.bg.elevated,
                  color: active ? theme.text.onPrimary : theme.text.primary,
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer",
                  padding: "6px 4px",
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
          {([
            { id: "prep", label: "1. Förberedelser" },
            { id: "match", label: "2. Match" },
            { id: "end", label: "3. Avslut" },
          ] as { id: "prep" | "match" | "end"; label: string }[]).map((st) => {
            const active = phase === st.id;
            return (
              <div
                key={st.id}
                style={{
                  textAlign: "center",
                  padding: "6px 4px",
                  borderRadius: theme.radius.md,
                  fontSize: 13,
                  fontWeight: active ? 700 : 500,
                  border: "1px solid " + (active ? theme.text.primary : theme.border.default),
                  color: active ? theme.text.primary : theme.text.secondary,
                }}
              >
                {st.label}
              </div>
            );
          })}
        </div>
        </>
        )}

        {tab === "match" && phase === "prep" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={cardStyle}>
              <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 8 }}>Förberedelser</div>
              {([
                { label: "Laguppställning Hemma", ok: state.homeLocked, action: "Till Lag", go: () => { setLineupTeam("home"); setTab("lineup"); } },
                { label: "Laguppställning Borta", ok: state.awayLocked, action: "Till Lag", go: () => { setLineupTeam("away"); setTab("lineup"); } },
                { label: "Matchinställningar (" + numPeriods + " × " + formatClock(PERIOD_LEN) + ")", ok: !!state.settingsOk, action: state.settingsOk ? "Ändra" : "Bekräfta", go: () => patchState({ settingsOk: !state.settingsOk }) },
                { label: "Funktionärer", ok: !!state.officialsOk, action: state.officialsOk ? "Ändra" : "Bekräfta", go: () => patchState({ officialsOk: !state.officialsOk }) },
                { label: "Hemmalaget försvarar i period 1: " + SIDE_LABELS[homeDefendsP1], ok: !!state.sidesOk, action: state.sidesOk ? "Ändra" : "Bekräfta", go: () => patchState({ sidesOk: !state.sidesOk }) },
              ]).map((it) => (
                <div key={it.label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: "8px 0", borderBottom: "1px solid " + theme.border.subtle }}>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{it.label}</div>
                    <div style={{ fontSize: 12, color: it.ok ? theme.text.success : theme.text.secondary }}>{it.ok ? "Klar / Låst" : "Ej klar"}</div>
                  </div>
                  <button type="button" onClick={it.go} style={{ ...btnBase, minHeight: 48, fontSize: 14 }}>
                    {it.action}
                  </button>
                </div>
              ))}
              <button type="button" onClick={() => setTab("music")} style={{ ...btnBase, width: "100%", marginTop: 10, fontSize: 14 }}>
                Öppna Inställningar (klocka och musik)
              </button>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Vilken sida försvarar hemmalaget i period 1?</div>
              <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>
                Lagen byter sida varje period. Förlängning räknas som en ny period, men kan ändras under matchen.
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}>
                {(["sekretariat", "bortre"] as SideKey[]).map((side) => {
                  const active = homeDefendsP1 === side;
                  return (
                    <button
                      key={side}
                      type="button"
                      onClick={() => patchState({ homeDefendsP1: side })}
                      style={{
                        ...btnBase,
                        fontSize: 15,
                        background: active ? theme.fill.primary : theme.bg.subtle,
                        color: active ? theme.text.onPrimary : theme.text.primary,
                      }}
                    >
                      {SIDE_LABELS[side]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Funktionärer (demo)</div>
              {["Domare", "Domare", "Linjedomare", "Linjedomare"].map((role, i) => (
                <label key={i} style={{ fontSize: 12, color: theme.text.secondary, display: "block", marginBottom: 6 }}>
                  {role} {i % 2 + 1}
                  <input
                    type="text"
                    disabled={!!state.officialsOk}
                    value={officials[i]}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      const next = [...officials];
                      next[i] = e.target.value;
                      patchState({ officials: next });
                    }}
                    style={{ width: "100%", boxSizing: "border-box", minHeight: 46, marginTop: 2, padding: "4px 10px", borderRadius: theme.radius.md, border: "1px solid " + theme.border.strong, background: theme.bg.base, color: theme.text.primary, fontSize: 15 }}
                  />
                </label>
              ))}
            </div>

            <button
              type="button"
              disabled={!(state.homeLocked && state.awayLocked && state.settingsOk && state.officialsOk && state.sidesOk)}
              onClick={startMatch}
              style={{
                ...btnBase,
                minHeight: 64,
                fontSize: 18,
                fontWeight: 700,
                background: theme.fill.primary,
                color: theme.text.onPrimary,
                border: "none",
                opacity: state.homeLocked && state.awayLocked && state.settingsOk && state.officialsOk && state.sidesOk ? 1 : 0.5,
              }}
            >
              Starta match
            </button>
          </div>
        )}

        {tab === "match" && phase === "end" && (() => {
          const periodsShown: PeriodKey[] = (["P1", "P2", "P3", "OT"] as PeriodKey[]).filter((p) => (p !== "P3" || numPeriods === 3) && (p !== "OT" || state.events.some((e) => e.period === "OT" && e.type === "goal")));
          const goalsBy = (team: TeamKey, p: PeriodKey) => state.events.filter((e) => e.type === "goal" && e.team === team && e.period === p).length;
          const chrono = [...state.events].reverse();
          const section = (title: string, list: MatchEvent[]) =>
            list.length === 0 ? null : (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{title}</div>
                {list.map((e) => (
                  <div key={e.id} style={{ fontSize: 13, padding: "4px 0", borderBottom: "1px solid " + theme.border.subtle }}>
                    {e.period} {e.timeStr} · {eventLabel(e)}
                  </div>
                ))}
              </div>
            );
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={cardStyle}>
                <div style={{ fontSize: 17, fontWeight: 700 }}>Matchprotokoll {signed ? "(låst)" : "(utkast)"}</div>
                <div style={{ fontSize: 28, fontWeight: 700, textAlign: "center", margin: "8px 0" }}>
                  {TEAM_NAMES.home} {stats.homeGoals} – {stats.awayGoals} {TEAM_NAMES.away}
                </div>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: "left", padding: 4 }}>Lag</th>
                      {periodsShown.map((p) => (
                        <th key={p} style={{ padding: 4 }}>{p}</th>
                      ))}
                      <th style={{ padding: 4 }}>Skott</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(["home", "away"] as TeamKey[]).map((t) => (
                      <tr key={t}>
                        <td style={{ padding: 4 }}>{TEAM_NAMES[t]}</td>
                        {periodsShown.map((p) => (
                          <td key={p} style={{ padding: 4, textAlign: "center" }}>{goalsBy(t, p)}</td>
                        ))}
                        <td style={{ padding: 4, textAlign: "center" }}>
                          {t === "home" ? stats.homeShots : stats.awayShots}
                          <div style={{ fontSize: 11, color: theme.text.secondary }}>
                            {periodsShown.map((p) => p + " " + stats.shotsByPeriod[p][t]).join(" · ")}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {section("Mål", chrono.filter((e) => e.type === "goal"))}
                {section("Utvisningar", chrono.filter((e) => e.type === "penalty"))}
                {section("Timeouts", chrono.filter((e) => e.type === "timeout"))}
                {section("Målvaktsbyten", chrono.filter((e) => e.type === "goalie"))}
                <div style={{ fontSize: 12, color: theme.text.secondary, marginTop: 10 }}>
                  Funktionärer: {officials.join(", ")}
                </div>
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Godkännande</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                  {(["home", "away"] as TeamKey[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={signed}
                      onClick={() => patchState({ approve: { ...approve, [t]: !approve[t] } })}
                      style={{ ...btnBase, fontSize: 14, background: approve[t] ? theme.fill.successSubtle : theme.bg.subtle, color: approve[t] ? theme.text.success : theme.text.primary }}
                    >
                      {approve[t] ? "✓ Lagledare " + (t === "home" ? "Hemma" : "Borta") + " godkänt" : "Lagledare " + (t === "home" ? "Hemma" : "Borta") + " godkänner"}
                    </button>
                  ))}
                </div>
                {!signed && !bankidPending && (
                  <button
                    type="button"
                    disabled={!(approve.home && approve.away)}
                    onClick={signBankId}
                    style={{ ...btnBase, width: "100%", minHeight: 60, fontWeight: 700, background: theme.fill.primary, color: theme.text.onPrimary, border: "none", opacity: approve.home && approve.away ? 1 : 0.5 }}
                  >
                    Domare godkänner och signerar med BankID (demo)
                  </button>
                )}
                {bankidPending && (
                  <div style={{ padding: 14, borderRadius: theme.radius.lg, border: "2px dashed " + theme.border.strong, textAlign: "center" }}>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>Öppna BankID… (simulerat)</div>
                    <div style={{ fontSize: 13, color: theme.text.secondary, marginTop: 4 }}>Väntar på domarens signering ⏳ Detta är en demo, ingen riktig BankID-förfrågan skickas.</div>
                  </div>
                )}
                {signed && (
                  <div style={{ fontSize: 15, fontWeight: 700, color: theme.text.success, textAlign: "center" }}>
                    Signerat {state.signedAt} (demo) – protokollet är låst
                  </div>
                )}
                {!signed && (
                  <button type="button" onClick={() => patchState({ phase: "match" })} style={{ ...btnBase, width: "100%", marginTop: 8, fontSize: 14 }}>
                    Tillbaka till matchen för att rätta
                  </button>
                )}
                <div style={{ fontSize: 12, color: theme.text.secondary, marginTop: 10 }}>
                  I verkligheten sker godkännande och signering i OVR/TSM enligt Svenska Ishockeyförbundets rutiner. Här är allt simulerat.
                </div>
              </div>
            </div>
          );
        })()}

        {/* MATCH TAB */}
        {tab === "match" && phase === "match" && (
          <>
            <div style={cardStyle}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 6,
                  marginBottom: 12,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", gap: 6 }}>
                  {(["P1", "P2", "P3", "OT"] as PeriodKey[]).filter((p) => p !== "P3" || numPeriods === 3).map((p) => {
                    const active = state.period === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => changePeriod(p)}
                        style={{
                          minHeight: 40,
                          minWidth: 46,
                          borderRadius: theme.radius.md,
                          border: "1px solid " + (active ? theme.text.primary : theme.border.default),
                          background: active ? theme.fill.primary : theme.bg.subtle,
                          color: active ? theme.text.onPrimary : theme.text.primary,
                          fontSize: 14,
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {p}
                      </button>
                    );
                  })}
                </div>
                <span
                  style={{
                    fontSize: 12,
                    fontWeight: 600,
                    color: clockRunning ? theme.text.success : theme.text.secondary,
                  }}
                >
                  {clockRunning ? "Klocka går (sim. Westerstrand)" : "Klocka stoppad"}
                </span>
              </div>

              <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 10 }}>
                {TEAM_NAMES.home} försvarar {SIDE_LABELS[homeDefendsSide(state.period, homeDefendsP1, numPeriods, otHomeDefends)].toLowerCase()} · {TEAM_NAMES.away} försvarar {SIDE_LABELS[oppositeSide(homeDefendsSide(state.period, homeDefendsP1, numPeriods, otHomeDefends))].toLowerCase()}
              </div>
              {state.period === "OT" && (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6, marginBottom: 10 }}>
                  {(["sekretariat", "bortre"] as SideKey[]).map((side) => {
                    const active = homeDefendsSide("OT", homeDefendsP1, numPeriods, otHomeDefends) === side;
                    return (
                      <button
                        key={side}
                        type="button"
                        onClick={() => patchState({ otHomeDefends: side })}
                        style={{
                          ...btnBase,
                          minHeight: 44,
                          fontSize: 12,
                          background: active ? theme.fill.primary : theme.bg.subtle,
                          color: active ? theme.text.onPrimary : theme.text.primary,
                        }}
                      >
                        OT: hemma försvarar {side === "sekretariat" ? "sekretariatet" : "bortre sidan"}
                      </button>
                    );
                  })}
                </div>
              )}

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr auto 1fr",
                  alignItems: "center",
                  gap: 8,
                  textAlign: "center",
                  marginBottom: 12,
                }}
              >
                <div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      borderBottom: "3px solid " + homeAccent,
                      paddingBottom: 4,
                      marginBottom: 4,
                    }}
                  >
                    {TEAM_NAMES.home}
                  </div>
                  <div style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.05, fontVariantNumeric: "tabular-nums" }}>
                    {stats.homeGoals}
                  </div>
                  <div style={{ fontSize: 12, color: theme.text.secondary, marginTop: 4 }}>
                    Skott: {stats.homeShots} · MV {goalieLabel(state.homeGoalie)}
                  </div>
                </div>

                <div style={{ fontSize: 28, fontWeight: 700, color: theme.text.tertiary }}>–</div>

                <div>
                  <div
                    style={{
                      fontSize: 14,
                      fontWeight: 700,
                      borderBottom: "3px solid " + awayAccent,
                      paddingBottom: 4,
                      marginBottom: 4,
                    }}
                  >
                    {TEAM_NAMES.away}
                  </div>
                  <div style={{ fontSize: 44, fontWeight: 700, lineHeight: 1.05, fontVariantNumeric: "tabular-nums" }}>
                    {stats.awayGoals}
                  </div>
                  <div style={{ fontSize: 12, color: theme.text.secondary, marginTop: 4 }}>
                    Skott: {stats.awayShots} · MV {goalieLabel(state.awayGoalie)}
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 8px",
                  borderRadius: theme.radius.lg,
                  background: theme.bg.subtle,
                  border: "1px solid " + theme.border.default,
                }}
              >
                <div
                  onClick={handleClockTap}
                  onDoubleClick={openAdjust}
                  title="Dubbeltryck för att justera klockan"
                  style={{
                    cursor: "pointer",
                    touchAction: "manipulation",
                    userSelect: "none",
                    fontSize: 46,
                    fontWeight: 700,
                    fontFamily: theme.font.mono,
                    fontVariantNumeric: "tabular-nums",
                    letterSpacing: "0.04em",
                    lineHeight: 1,
                    minWidth: "5.4ch",
                    display: "inline-block",
                    textAlign: "center",
                  }}
                >
                  {formatClock(dispSec(state.clockSec))}
                </div>
                <div style={{ fontSize: 12, color: theme.text.secondary }}>
                  {clockMode === "down" ? "Räknar ner" : "Räknar upp"} · speltid {elapsedTimeStr(state.period, state.clockSec)}
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "64px 1fr 64px", gap: 8, width: "100%" }}>
                  <button
                    type="button"
                    onClick={() => adjustClock(-10)}
                    style={{ ...btnBase, minHeight: 56, fontSize: 15 }}
                  >
                    −10s
                  </button>
                  <button
                    type="button"
                    onClick={() => setClockRunning((r) => !r)}
                    style={{
                      ...btnBase,
                      minHeight: 62,
                      fontSize: 20,
                      fontWeight: 700,
                      background: clockRunning ? theme.fill.dangerSubtle : theme.fill.successSubtle,
                      color: clockRunning ? theme.text.danger : theme.text.success,
                      border: "2px solid " + (clockRunning ? theme.text.danger : theme.text.success),
                    }}
                  >
                    {clockRunning ? "STOPP" : "START"}
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustClock(10)}
                    style={{ ...btnBase, minHeight: 56, fontSize: 15 }}
                  >
                    +10s
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={openAdjust}
                style={{ ...btnBase, minHeight: 44, width: "100%", marginTop: 8, fontSize: 14, color: theme.text.secondary }}
              >
                Justera klockan (eller dubbeltryck på tiden)
              </button>

              {adjOpen && (
                <div
                  style={{
                    marginTop: 10,
                    padding: 12,
                    borderRadius: theme.radius.lg,
                    border: "2px solid " + theme.text.primary,
                    background: theme.bg.base,
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 16, fontWeight: 700 }}>Justera matchklockan</div>
                  <div style={{ fontSize: 12, color: theme.text.secondary }}>
                    Klockan är pausad medan du justerar.{adjWasRunning ? " Den startar igen efter Spara eller Avbryt." : ""} Utvisningarna följer med den nya tiden.
                  </div>
                  <div style={{ fontSize: 40, fontWeight: 700, fontFamily: theme.font.mono, fontVariantNumeric: "tabular-nums", textAlign: "center" }}>
                    {formatClock(dispSec(adjSec))}
                  </div>
                  <div style={{ fontSize: 12, color: theme.text.secondary, textAlign: "center" }}>
                    Nu {formatClock(dispSec(state.clockSec))} → ny tid {formatClock(dispSec(adjSec))} ({clockMode === "down" ? "räknar ner" : "räknar upp"})
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                    {[-10, -1, 1, 10].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => nudgeAdjust(d)}
                        style={{ ...btnBase, minHeight: 56, fontSize: 17, fontWeight: 700 }}
                      >
                        {(d > 0 ? "+" : "−") + Math.abs(d) + " s"}
                      </button>
                    ))}
                  </div>
                  <label style={{ fontSize: 13, color: theme.text.secondary }}>
                    Skriv tid (mm:ss, 00:00–{formatClock(periodLengthSec(state.period))})
                    <input
                      type="text"
                      inputMode="numeric"
                      value={adjText}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => onAdjText(e.target.value)}
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        minHeight: 52,
                        marginTop: 4,
                        padding: "6px 10px",
                        borderRadius: theme.radius.md,
                        border: "1px solid " + (adjErr ? theme.text.danger : theme.border.strong),
                        background: theme.bg.base,
                        color: theme.text.primary,
                        fontSize: 20,
                        fontFamily: theme.font.mono,
                      }}
                    />
                  </label>
                  {adjErr && <div style={{ fontSize: 13, color: theme.text.danger }}>{adjErr}</div>}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <button type="button" onClick={() => closeAdjust(false)} style={{ ...btnBase }}>
                      Avbryt
                    </button>
                    <button
                      type="button"
                      disabled={!!adjErr}
                      onClick={() => closeAdjust(true)}
                      style={{ ...btnBase, background: theme.fill.primary, color: theme.text.onPrimary, border: "none", opacity: adjErr ? 0.5 : 1 }}
                    >
                      Spara
                    </button>
                  </div>
                </div>
              )}

              {state.activePenalties.length > 0 && (
                <div style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ fontSize: 12, fontWeight: 700, color: theme.text.secondary }}>
                    PÅGÅENDE UTVISNINGAR (räknar ner med klockan)
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {state.activePenalties.map((pen) => (
                      <div
                        key={pen.id}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "8px 10px",
                          borderRadius: theme.radius.md,
                          background: theme.fill.warningSubtle,
                          border: "1px solid " + theme.border.strong,
                          fontSize: 14,
                          fontWeight: 600,
                        }}
                      >
                        <span>
                          {pen.team === "home" ? "H" : "B"} #{pen.playerNo === 0 ? "Lag" : pen.playerNo} · {pen.offence}
                        </span>
                        <span style={{ fontFamily: theme.font.mono, fontWeight: 700, color: theme.text.warning, fontVariantNumeric: "tabular-nums", minWidth: "5.4ch", display: "inline-block", textAlign: "right" }}>
                          {formatClock(pen.remainingSec)}
                        </span>
                        <button
                          type="button"
                          onClick={() => clearPenaltyEarly(pen.id)}
                          style={{
                            border: "none",
                            background: "transparent",
                            color: theme.text.secondary,
                            cursor: "pointer",
                            fontSize: 13,
                            fontWeight: 700,
                            padding: "2px 4px",
                          }}
                          title="Avsluta utvisning"
                        >
                          ✕
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {goalTeam && (
              <div
                style={{
                  ...cardStyle,
                  border: "2px solid " + (goalTeam === "home" ? homeAccent : awayAccent),
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 10,
                  }}
                >
                  <div style={{ fontSize: 18, fontWeight: 700 }}>Mål — {TEAM_NAMES[goalTeam]}</div>
                  <button
                    type="button"
                    onClick={() => setGoalTeam(null)}
                    style={{
                      minHeight: 40,
                      padding: "4px 12px",
                      borderRadius: theme.radius.md,
                      border: "1px solid " + theme.border.default,
                      background: theme.bg.subtle,
                      color: theme.text.primary,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Avbryt
                  </button>
                </div>

                <div
                  style={{
                    fontSize: 13,
                    color: theme.text.secondary,
                    marginBottom: 10,
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 10,
                  }}
                >
                  <span>Tid: <strong>{goalTime}</strong></span>
                  <span>Situat.: <strong>{goalGs}</strong></span>
                  <span>Mål: <strong>{goalScorer ? "#" + goalScorer : "—"}</strong></span>
                  <span>A1: <strong>{goalA1 ? "#" + goalA1 : "—"}</strong></span>
                  <span>A2: <strong>{goalA2 ? "#" + goalA2 : "—"}</strong></span>
                </div>

                {goalStep === "scorer" && (
                  <>
                    <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
                      1. Tryck målskyttens nummer:
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                      {rosterForGoal
                        .filter((p) => p.pos !== "MV")
                        .map((p) => (
                          <button
                            key={p.no}
                            type="button"
                            onClick={() => {
                              setGoalScorer(p.no);
                              setGoalStep("a1");
                            }}
                            style={{ ...btnBase, minHeight: 56, fontSize: 20, fontWeight: 700 }}
                          >
                            {p.no}
                          </button>
                        ))}
                    </div>
                  </>
                )}

                {goalStep === "a1" && (
                  <>
                    <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
                      2. Första assist (målskytt #{goalScorer}):
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setGoalA1(null);
                        setGoalA2(null);
                        setGoalStep("confirm");
                      }}
                      style={{ ...btnBase, width: "100%", marginBottom: 8, background: theme.fill.secondary }}
                    >
                      Ingen assist → gå till bekräfta
                    </button>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                      {rosterForGoal
                        .filter((p) => p.no !== goalScorer)
                        .map((p) => (
                          <button
                            key={p.no}
                            type="button"
                            onClick={() => {
                              setGoalA1(p.no);
                              setGoalStep("a2");
                            }}
                            style={{ ...btnBase, minHeight: 56, fontSize: 20, fontWeight: 700 }}
                          >
                            {p.no}
                          </button>
                        ))}
                    </div>
                  </>
                )}

                {goalStep === "a2" && (
                  <>
                    <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
                      3. Andra assist (mål #{goalScorer}, A1 #{goalA1}):
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setGoalA2(null);
                        setGoalStep("confirm");
                      }}
                      style={{ ...btnBase, width: "100%", marginBottom: 8, background: theme.fill.secondary }}
                    >
                      Ingen 2:a assist → gå till bekräfta
                    </button>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                      {rosterForGoal
                        .filter((p) => p.no !== goalScorer && p.no !== goalA1)
                        .map((p) => (
                          <button
                            key={p.no}
                            type="button"
                            onClick={() => {
                              setGoalA2(p.no);
                              setGoalStep("confirm");
                            }}
                            style={{ ...btnBase, minHeight: 56, fontSize: 20, fontWeight: 700 }}
                          >
                            {p.no}
                          </button>
                        ))}
                    </div>
                  </>
                )}

                {goalStep === "confirm" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ fontSize: 15, fontWeight: 700 }}>4. Kontrollera och bekräfta mål:</div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      <label style={{ fontSize: 13, color: theme.text.secondary }}>
                        Tid (auto från klockan)
                        <input
                          type="text"
                          value={goalTime}
                          onChange={(e: ChangeEvent<HTMLInputElement>) => setGoalTime(e.target.value)}
                          style={{
                            width: "100%",
                            boxSizing: "border-box",
                            minHeight: 46,
                            marginTop: 4,
                            padding: "6px 10px",
                            borderRadius: theme.radius.md,
                            border: "1px solid " + theme.border.strong,
                            background: theme.bg.base,
                            color: theme.text.primary,
                            fontSize: 16,
                            fontFamily: theme.font.mono,
                          }}
                        />
                      </label>
                      <div>
                        <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 4 }}>
                          Spelsituation (förslag)
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                          {["EQ", "PP1", "PP2", "SH1"].map((gs) => (
                            <button
                              key={gs}
                              type="button"
                              onClick={() => setGoalGs(gs)}
                              style={{
                                minHeight: 44,
                                padding: "4px 8px",
                                borderRadius: theme.radius.md,
                                border: "1px solid " + (goalGs === gs ? theme.text.primary : theme.border.default),
                                background: goalGs === gs ? theme.fill.primary : theme.bg.subtle,
                                color: goalGs === gs ? theme.text.onPrimary : theme.text.primary,
                                fontSize: 13,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              {gs}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 4 }}>
                        Plus-femma på isen (förslag från laguppställning):
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                        {[1, 2, 3, 4].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setGoalPlusLine(n)}
                            style={{
                              minHeight: 44,
                              borderRadius: theme.radius.md,
                              border: "1px solid " + (goalPlusLine === n ? theme.text.primary : theme.border.default),
                              background: goalPlusLine === n ? theme.fill.primary : theme.bg.subtle,
                              color: goalPlusLine === n ? theme.text.onPrimary : theme.text.primary,
                              fontSize: 14,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            Femma {n}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 4 }}>
                        Minus-femma (motståndare):
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                        {[1, 2, 3, 4].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setGoalMinusLine(n)}
                            style={{
                              minHeight: 44,
                              borderRadius: theme.radius.md,
                              border: "1px solid " + (goalMinusLine === n ? theme.text.primary : theme.border.default),
                              background: goalMinusLine === n ? theme.fill.primary : theme.bg.subtle,
                              color: goalMinusLine === n ? theme.text.onPrimary : theme.text.primary,
                              fontSize: 14,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            Femma {n}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setGoalEng((v) => !v)}
                      style={{
                        minHeight: 44,
                        borderRadius: theme.radius.md,
                        border: "1px solid " + (goalEng ? theme.text.primary : theme.border.default),
                        background: goalEng ? theme.fill.accentSubtle : theme.bg.subtle,
                        color: theme.text.primary,
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {goalEng ? "✓ Tom bur (ENG)" : "Tom bur (ENG)"}
                    </button>

                    <button
                      type="button"
                      onClick={confirmGoal}
                      style={{
                        ...btnBase,
                        minHeight: 62,
                        fontSize: 18,
                        fontWeight: 700,
                        background: theme.fill.primary,
                        color: theme.text.onPrimary,
                        border: "none",
                      }}
                    >
                      BEKRÄFTA MÅL (#{goalScorer}
                      {goalA1 ? ", A: #" + goalA1 : ""}
                      {goalA2 ? ", #" + goalA2 : ""})
                    </button>
                  </div>
                )}
              </div>
            )}

            {penTeam && (
              <div style={{ ...cardStyle, border: "2px solid " + theme.text.warning }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 10,
                  }}
                >
                  <div style={{ fontSize: 18, fontWeight: 700 }}>
                    Utvisning — {TEAM_NAMES[penTeam]} ({penTime})
                  </div>
                  <button
                    type="button"
                    onClick={() => setPenTeam(null)}
                    style={{
                      minHeight: 40,
                      padding: "4px 12px",
                      borderRadius: theme.radius.md,
                      border: "1px solid " + theme.border.default,
                      background: theme.bg.subtle,
                      color: theme.text.primary,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Avbryt
                  </button>
                </div>

                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>
                  1. Spelare {penPlayer !== null ? "(vald: " + (penPlayer === 0 ? "Lagstraff" : "#" + penPlayer) + ")" : ""}:
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, marginBottom: 12 }}>
                  <button
                    type="button"
                    onClick={() => setPenPlayer(0)}
                    style={{
                      ...btnBase,
                      minHeight: 48,
                      fontSize: 13,
                      background: penPlayer === 0 ? theme.fill.primary : theme.bg.subtle,
                      color: penPlayer === 0 ? theme.text.onPrimary : theme.text.primary,
                    }}
                  >
                    Lag
                  </button>
                  {rosterForPen.slice(0, 14).map((p) => {
                    const active = penPlayer === p.no;
                    return (
                      <button
                        key={p.no}
                        type="button"
                        onClick={() => setPenPlayer(p.no)}
                        style={{
                          ...btnBase,
                          minHeight: 48,
                          fontSize: 17,
                          background: active ? theme.fill.primary : theme.bg.subtle,
                          color: active ? theme.text.onPrimary : theme.text.primary,
                        }}
                      >
                        {p.no}
                      </button>
                    );
                  })}
                </div>

                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>2. Minuter:</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginBottom: 12 }}>
                  {PENALTY_MINUTES.map((m) => {
                    const active = penMin === m.min;
                    return (
                      <button
                        key={m.min}
                        type="button"
                        onClick={() => setPenMin(m.min)}
                        style={{
                          ...btnBase,
                          minHeight: 50,
                          fontSize: 14,
                          background: active ? theme.fill.primary : theme.bg.subtle,
                          color: active ? theme.text.onPrimary : theme.text.primary,
                        }}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>3. Förseelse:</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                  {OFFENCES.map((off) => {
                    const active = penOffence === off;
                    return (
                      <button
                        key={off}
                        type="button"
                        onClick={() => setPenOffence(off)}
                        style={{
                          minHeight: 46,
                          padding: "6px 12px",
                          borderRadius: theme.radius.md,
                          border: "1px solid " + (active ? theme.text.primary : theme.border.default),
                          background: active ? theme.fill.primary : theme.bg.subtle,
                          color: active ? theme.text.onPrimary : theme.text.primary,
                          fontSize: 14,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        {off}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={penPlayer === null}
                  onClick={confirmPenalty}
                  style={{
                    ...btnBase,
                    width: "100%",
                    minHeight: 60,
                    fontSize: 17,
                    fontWeight: 700,
                    opacity: penPlayer === null ? 0.5 : 1,
                    background: theme.fill.primary,
                    color: theme.text.onPrimary,
                    border: "none",
                  }}
                >
                  {penPlayer === null
                    ? "Välj spelare ovan"
                    : "BEKRÄFTA UTVISNING (" + (penPlayer === 0 ? "Lag" : "#" + penPlayer) + ", " + penMin + " min " + penOffence + ")"}
                </button>
              </div>
            )}

            {pause.active && (
              <div style={{ ...cardStyle, border: "2px solid " + theme.text.primary }}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary }}>PERIODPAUS</div>
                <div style={{ fontSize: 40, fontWeight: 700, fontFamily: theme.font.mono, fontVariantNumeric: "tabular-nums", textAlign: "center", margin: "4px 0" }}>
                  Paus – {formatClock(pause.remaining)}
                </div>
                <div style={{ fontSize: 13, textAlign: "center", color: theme.text.secondary, marginBottom: 8 }}>
                  Pausmusik: {music.playing !== null ? TRACKS[music.playing] : "Tyst"}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginBottom: 8 }}>
                  {[-60, -10, 10, 60].map((d) => (
                    <button key={d} type="button" onClick={() => adjustPause(d)} style={{ ...btnBase, minHeight: 56, fontSize: 15, fontWeight: 700 }}>
                      {(d > 0 ? "+" : "−") + (Math.abs(d) === 60 ? "1 min" : "10 s")}
                    </button>
                  ))}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6, marginBottom: 8 }}>
                  <input
                    type="text"
                    inputMode="numeric"
                    placeholder="mm:ss, t.ex. 14:30"
                    value={pauseText}
                    onChange={(e: ChangeEvent<HTMLInputElement>) => setPauseText(e.target.value)}
                    style={{ minHeight: 52, borderRadius: theme.radius.md, border: "1px solid " + theme.border.strong, background: theme.bg.base, color: theme.text.primary, fontSize: 18, fontFamily: theme.font.mono, padding: "4px 10px" }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const v = parseMmSs(pauseText);
                      if (v !== null) {
                        setPause({ remaining: v });
                        setPauseText("");
                      }
                    }}
                    style={{ ...btnBase, fontSize: 14 }}
                  >
                    Sätt tid
                  </button>
                </div>
                {pauseText !== "" && parseMmSs(pauseText) === null && (
                  <div style={{ fontSize: 12, color: theme.text.danger, marginBottom: 8 }}>Skriv tiden som mm:ss</div>
                )}
                <button type="button" onClick={() => endPause("Paus avslutad manuellt")} style={{ ...btnBase, width: "100%" }}>
                  Avsluta paus
                </button>
              </div>
            )}

            {state.clockSec <= 0 && (state.period === "OT" || state.period === (numPeriods === 2 ? "P2" : "P3")) && (
              <button type="button" onClick={goToEnd} style={{ ...btnBase, width: "100%", fontWeight: 700 }}>
                Avsluta match → protokoll
              </button>
            )}

            {!pause.active && state.clockSec <= 0 && (
              <button type="button" onClick={startPause} style={{ ...btnBase, width: "100%" }}>
                Starta paus ({formatClock(pause.length)})
              </button>
            )}

            <div style={{ ...cardStyle, padding: 10, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <div style={{ fontSize: 13 }}>
                <span style={{ color: theme.text.secondary }}>Musik (demo): </span>
                <strong>{music.playing !== null ? TRACKS[music.playing] : "Tyst"}</strong>
              </div>
              <button type="button" onClick={() => setTab("music")} style={{ ...btnBase, minHeight: 40, fontSize: 13, padding: "4px 10px" }}>
                Musik
              </button>
            </div>

            {mvTeam && (
              <div style={{ ...cardStyle, border: "2px solid " + (mvTeam === "home" ? homeAccent : awayAccent) }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 8 }}>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>
                    MV-byte {mvTeam === "home" ? "Hemma" : "Borta"} · nu {goalieLabel(mvTeam === "home" ? state.homeGoalie : state.awayGoalie)}
                  </div>
                  <button type="button" onClick={() => setMvTeam(null)} style={{ ...btnBase, minHeight: 44, fontSize: 14 }}>
                    Avbryt
                  </button>
                </div>
                <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>
                  Tid: {elapsedTimeStr(state.period, state.clockSec)} (speltid). Välj målvakten som går in.
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Målvakter</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 10 }}>
                  {(mvTeam === "home" ? HOME_ROSTER : AWAY_ROSTER).filter((p) => p.pos === "MV").map((p) => (
                    <button key={p.no} type="button" onClick={() => changeGoalie(mvTeam, p.no)} style={{ ...btnBase, minHeight: 60, fontSize: 20, fontWeight: 700 }}>
                      #{p.no}
                    </button>
                  ))}
                  <button type="button" onClick={() => changeGoalie(mvTeam, 0)} style={{ ...btnBase, minHeight: 60, fontSize: 15, fontWeight: 700 }}>
                    Tom kasse
                  </button>
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, color: theme.text.secondary }}>Annan spelare (reserv)</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
                  {(mvTeam === "home" ? HOME_ROSTER : AWAY_ROSTER).filter((p) => p.pos !== "MV").map((p) => (
                    <button key={p.no} type="button" onClick={() => changeGoalie(mvTeam, p.no)} style={{ ...btnBase, minHeight: 56, fontSize: 16 }}>
                      {p.no}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {!goalTeam && !penTeam && !mvTeam && state.role !== "tidtagare" && (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => openGoalWizard("home")}
                    style={{
                      ...btnBase,
                      minHeight: 72,
                      fontSize: 18,
                      fontWeight: 700,
                      borderLeft: "6px solid " + homeAccent,
                    }}
                  >
                    MÅL HEMMA
                  </button>
                  <button
                    type="button"
                    onClick={() => openGoalWizard("away")}
                    style={{
                      ...btnBase,
                      minHeight: 72,
                      fontSize: 18,
                      fontWeight: 700,
                      borderLeft: "6px solid " + awayAccent,
                    }}
                  >
                    MÅL BORTA
                  </button>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <button
                    type="button"
                    onClick={() => openPenaltyWizard("home")}
                    style={{
                      ...btnBase,
                      minHeight: 64,
                      fontSize: 16,
                      borderLeft: "6px solid " + homeAccent,
                    }}
                  >
                    Utvisning Hemma
                  </button>
                  <button
                    type="button"
                    onClick={() => openPenaltyWizard("away")}
                    style={{
                      ...btnBase,
                      minHeight: 64,
                      fontSize: 16,
                      borderLeft: "6px solid " + awayAccent,
                    }}
                  >
                    Utvisning Borta
                  </button>
                </div>

                <div style={{ ...cardStyle, padding: 10 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Skott mot mål på respektive sida</div>
                  <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 8 }}>
                    Båsen räknar skott mot målet på sin sida. Appen översätter till lag utifrån vilken ände lagen försvarar i perioden.
                  </div>
                  {(["sekretariat", "bortre"] as SideKey[]).map((side) => {
                    const attacker = attackingTeam(side, state.period, homeDefendsP1, numPeriods, otHomeDefends);
                    const accent = attacker === "home" ? homeAccent : awayAccent;
                    return (
                      <div key={side} style={{ marginBottom: 8 }}>
                        <div style={{ fontSize: 13, fontWeight: 700, borderLeft: "6px solid " + accent, paddingLeft: 8, marginBottom: 6 }}>
                          {SIDE_LABELS[side]} · anfaller: {TEAM_NAMES[attacker]}
                        </div>
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 72px", gap: 8 }}>
                          <button type="button" onClick={() => addShotOnSide(side)} style={{ ...btnBase, minHeight: 52, fontSize: 14 }}>
                            +1 skott mot målet på vår sida
                          </button>
                          <button type="button" onClick={() => removeShotOnSide(side)} style={{ ...btnBase, minHeight: 52, fontSize: 14 }}>
                            −1
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  <div style={{ fontSize: 12, color: theme.text.secondary }}>
                    Skott {TEAM_NAMES.home} {stats.homeShots} · {TEAM_NAMES.away} {stats.awayShots}
                    {" · "}
                    {state.period} {stats.shotsByPeriod[state.period].home}–{stats.shotsByPeriod[state.period].away}
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 8 }}>
                  <button
                    type="button"
                    onClick={() => requestTimeout("home")}
                    style={{ ...btnBase, minHeight: 56, fontSize: 14, opacity: timeoutsUsed.home > 0 && toConfirm !== "home" ? 0.6 : 1 }}
                  >
                    {timeoutLabel("home")}
                  </button>
                  <button
                    type="button"
                    onClick={() => requestTimeout("away")}
                    style={{ ...btnBase, minHeight: 56, fontSize: 14, opacity: timeoutsUsed.away > 0 && toConfirm !== "away" ? 0.6 : 1 }}
                  >
                    {timeoutLabel("away")}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMvTeam("home")}
                    style={{ ...btnBase, minHeight: 56, fontSize: 14 }}
                  >
                    MV-byte Hemma (nu {goalieLabel(state.homeGoalie)})
                  </button>
                  <button
                    type="button"
                    onClick={() => setMvTeam("away")}
                    style={{ ...btnBase, minHeight: 56, fontSize: 14 }}
                  >
                    MV-byte Borta (nu {goalieLabel(state.awayGoalie)})
                  </button>
                </div>

                <div style={{ ...cardStyle, display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ fontSize: 13, color: theme.text.secondary }}>
                    {state.events.length > 0
                      ? "Senaste: " + eventLabel(state.events[0])
                      : "Inga händelser ännu — tryck START och prova ett mål eller en utvisning."}
                  </div>
                  <button
                    type="button"
                    disabled={state.events.length === 0}
                    onClick={undoLastEvent}
                    style={{
                      ...btnBase,
                      minHeight: 52,
                      opacity: state.events.length === 0 ? 0.45 : 1,
                      color: theme.text.danger,
                      borderColor: theme.border.default,
                    }}
                  >
                    Ångra senaste händelsen
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        {tab === "box" && (() => {
          const side = sideForRole(state.role ?? "boxSekretariat") ?? "sekretariat";
          const attacker = attackingTeam(side, state.period, homeDefendsP1, numPeriods, otHomeDefends);
          const defender = defendingTeam(side, state.period, homeDefendsP1, numPeriods, otHomeDefends);
          const accent = attacker === "home" ? homeAccent : awayAccent;
          const sideShots = shotsAgainstSide(side);
          const periodShots = shotsAgainstSide(side, state.period);
          const matchOpen = (state.phase ?? "prep") === "match";
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={cardStyle}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary }}>UTVISNINGSBÅSANSVARIG</div>
                <div style={{ fontSize: 20, fontWeight: 700, margin: "4px 0 8px" }}>{SIDE_LABELS[side]}</div>
                <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>
                  {state.period} · {TEAM_NAMES[defender]} försvarar målet på vår sida.
                </div>
                <div
                  style={{
                    padding: 12,
                    borderRadius: theme.radius.lg,
                    borderLeft: "8px solid " + accent,
                    background: theme.bg.subtle,
                    marginBottom: 10,
                  }}
                >
                  <div style={{ fontSize: 12, color: theme.text.secondary }}>Anfaller vårt mål just nu</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: accent }}>{TEAM_NAMES[attacker]}</div>
                </div>
                {!matchOpen && (
                  <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>
                    Skotträkningen öppnar när matchen har startats.
                  </div>
                )}
                <button
                  type="button"
                  disabled={!matchOpen}
                  onClick={() => addShotOnSide(side)}
                  style={{ ...btnBase, width: "100%", minHeight: 72, fontSize: 18, fontWeight: 700, marginBottom: 8, opacity: matchOpen ? 1 : 0.5 }}
                >
                  +1 skott mot målet på vår sida
                </button>
                <button
                  type="button"
                  disabled={!matchOpen}
                  onClick={() => removeShotOnSide(side)}
                  style={{ ...btnBase, width: "100%", minHeight: 52, fontSize: 15, opacity: matchOpen ? 1 : 0.5 }}
                >
                  −1 skott
                </button>
                <div style={{ fontSize: 13, color: theme.text.secondary, marginTop: 10 }}>
                  Skott mot vårt mål: {periodShots} i {state.period} · {sideShots} totalt
                </div>
                <div style={{ fontSize: 12, color: theme.text.secondary, marginTop: 6 }}>
                  Ett registrerat mål räknas redan som ett skott mot vårt mål.
                </div>
                <div style={{ fontSize: 13, marginTop: 6 }}>
                  Översatt: {TEAM_NAMES.home} {stats.homeShots} · {TEAM_NAMES.away} {stats.awayShots}
                </div>
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary, marginBottom: 8 }}>
                  PÅGÅENDE UTVISNINGAR
                </div>
                {state.activePenalties.length === 0 ? (
                  <div style={{ fontSize: 14, color: theme.text.secondary }}>Inga pågående utvisningar.</div>
                ) : (
                  state.activePenalties.map((pen) => (
                    <div key={pen.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "8px 0", borderBottom: "1px solid " + theme.border.subtle }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>
                        {TEAM_NAMES[pen.team]} #{pen.playerNo === 0 ? "Lag" : pen.playerNo} · {pen.offence}
                      </div>
                      <div style={{ fontFamily: theme.font.mono, fontWeight: 700 }}>{formatClock(pen.remainingSec)}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })()}

        {/* LINEUP TAB */}
        {tab === "lineup" && (
          <div style={cardStyle}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
              {(["home", "away"] as TeamKey[]).map((t) => {
                const active = lineupTeam === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setLineupTeam(t);
                      setSelectedRosterNo(null);
                    }}
                    style={{
                      ...btnBase,
                      minHeight: 52,
                      background: active ? theme.fill.primary : theme.bg.subtle,
                      color: active ? theme.text.onPrimary : theme.text.primary,
                    }}
                  >
                    {TEAM_NAMES[t]}
                  </button>
                );
              })}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                marginBottom: 12,
                flexWrap: "wrap",
              }}
            >
              <div style={{ fontSize: 13, color: theme.text.secondary }}>
                {currentLocked
                  ? "Uppställningen är låst. Lås upp för att ändra femmor."
                  : selectedRosterNo !== null
                    ? "Vald spelare: #" + selectedRosterNo + " — tryck på en plats nedan."
                    : "Tryck på en spelare i truppen, sedan på en plats i femman."}
              </div>
              <button
                type="button"
                onClick={toggleLockLineup}
                style={{
                  minHeight: 46,
                  padding: "6px 14px",
                  borderRadius: theme.radius.md,
                  border: "1px solid " + (currentLocked ? theme.text.success : theme.text.primary),
                  background: currentLocked ? theme.fill.successSubtle : theme.fill.primary,
                  color: currentLocked ? theme.text.success : theme.text.onPrimary,
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {currentLocked ? "Låst ✓ (Lås upp)" : "Lås uppställning"}
              </button>
            </div>

            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Trupp (nummer & position)</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
              {currentLineupRoster.map((p) => {
                const selected = selectedRosterNo === p.no;
                return (
                  <button
                    key={p.no}
                    type="button"
                    disabled={currentLocked}
                    onClick={() => setSelectedRosterNo(selected ? null : p.no)}
                    style={{
                      minHeight: 48,
                      minWidth: 58,
                      padding: "4px 8px",
                      borderRadius: theme.radius.md,
                      border: "2px solid " + (selected ? theme.text.primary : theme.border.default),
                      background: selected ? theme.fill.primary : theme.bg.subtle,
                      color: selected ? theme.text.onPrimary : theme.text.primary,
                      fontSize: 14,
                      fontWeight: 700,
                      cursor: currentLocked ? "default" : "pointer",
                      opacity: currentLocked ? 0.65 : 1,
                    }}
                  >
                    #{p.no} <span style={{ fontSize: 11, fontWeight: 500 }}>{p.pos}</span>
                  </button>
                );
              })}
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Startande målvakt</div>
              <button
                type="button"
                disabled={currentLocked}
                onClick={assignToGoalieSlot}
                style={{
                  ...btnBase,
                  minHeight: 52,
                  width: "100%",
                  borderStyle: selectedRosterNo !== null && !currentLocked ? "dashed" : "solid",
                }}
              >
                MV: {currentLineup.goalie ? "#" + currentLineup.goalie : "Tom plats"}
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {currentLineup.lines.map((row, lineIdx) => (
                <div key={lineIdx}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
                    Femma {lineIdx + 1}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
                    {row.map((cell, slotIdx) => (
                      <button
                        key={slotIdx}
                        type="button"
                        disabled={currentLocked}
                        onClick={() => assignToLineSlot(lineIdx, slotIdx)}
                        style={{
                          minHeight: 54,
                          borderRadius: theme.radius.md,
                          border:
                            selectedRosterNo !== null && !currentLocked
                              ? "2px dashed " + theme.text.primary
                              : "1px solid " + theme.border.default,
                          background: theme.bg.subtle,
                          color: theme.text.primary,
                          fontSize: 14,
                          fontWeight: 700,
                          cursor: currentLocked ? "default" : "pointer",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: 4,
                        }}
                      >
                        <span style={{ fontSize: 10, color: theme.text.secondary }}>
                          {SLOT_LABELS[slotIdx]}
                        </span>
                        <span>{cell !== null ? "#" + cell : "—"}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* LOG TAB */}
        {tab === "log" && (
          <div style={cardStyle}>
            <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }}>
              Händelselogg ({state.events.length})
            </div>
            {state.events.length === 0 ? (
              <div style={{ fontSize: 14, color: theme.text.secondary }}>
                Inga händelser registrerade ännu. Gå till fliken Match för att lägga till mål, utvisningar eller skott.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {state.events.map((ev) => {
                  const isEditing = editingId === ev.id;
                  return (
                    <div
                      key={ev.id}
                      style={{
                        padding: 12,
                        borderRadius: theme.radius.lg,
                        background: theme.bg.subtle,
                        border: "1px solid " + theme.border.default,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          marginBottom: 4,
                        }}
                      >
                        <div style={{ fontSize: 13, fontWeight: 700, fontFamily: theme.font.mono }}>
                          {ev.period} · {ev.timeStr} · {TEAM_NAMES[ev.type === "shot" ? resolvedShotTeam(ev) : ev.team]}
                        </div>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            color: ev.synced ? theme.text.success : theme.text.warning,
                          }}
                        >
                          {ev.synced ? "Synkad (demo)" : "I offline-kö"}
                        </span>
                      </div>

                      {!isEditing ? (
                        <>
                          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>
                            {eventLabel(ev)}
                          </div>
                          {ev.type === "goal" && (
                            <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 8 }}>
                              +/-: Femma {ev.plusLine ?? 1} (+) mot Femma {ev.minusLine ?? 1} (−)
                            </div>
                          )}
                          <div style={{ display: "flex", gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => startEditEvent(ev)}
                              style={{
                                minHeight: 42,
                                padding: "4px 12px",
                                borderRadius: theme.radius.md,
                                border: "1px solid " + theme.border.strong,
                                background: theme.bg.elevated,
                                color: theme.text.primary,
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              Ändra
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteEvent(ev.id)}
                              style={{
                                minHeight: 42,
                                padding: "4px 12px",
                                borderRadius: theme.radius.md,
                                border: "1px solid " + theme.border.default,
                                background: theme.bg.elevated,
                                color: theme.text.danger,
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              Ta bort
                            </button>
                          </div>
                        </>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                            <label style={{ fontSize: 12 }}>
                              Tid
                              <input
                                type="text"
                                value={editTime}
                                onChange={(e: ChangeEvent<HTMLInputElement>) => setEditTime(e.target.value)}
                                style={{
                                  width: "100%",
                                  boxSizing: "border-box",
                                  minHeight: 40,
                                  padding: "4px 8px",
                                  borderRadius: theme.radius.sm,
                                  border: "1px solid " + theme.border.strong,
                                  background: theme.bg.base,
                                  color: theme.text.primary,
                                }}
                              />
                            </label>
                            {(ev.type === "goal" || ev.type === "penalty" || ev.type === "goalie") && (
                              <label style={{ fontSize: 12 }}>
                                Spelarnr
                                <input
                                  type="number"
                                  value={editPlayer}
                                  onChange={(e: ChangeEvent<HTMLInputElement>) => setEditPlayer(e.target.value)}
                                  style={{
                                    width: "100%",
                                    boxSizing: "border-box",
                                    minHeight: 40,
                                    padding: "4px 8px",
                                    borderRadius: theme.radius.sm,
                                    border: "1px solid " + theme.border.strong,
                                    background: theme.bg.base,
                                    color: theme.text.primary,
                                  }}
                                />
                              </label>
                            )}
                          </div>
                          {ev.type === "goal" && (
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                              <label style={{ fontSize: 12 }}>
                                Assist 1
                                <input
                                  type="number"
                                  value={editA1}
                                  onChange={(e: ChangeEvent<HTMLInputElement>) => setEditA1(e.target.value)}
                                  style={{
                                    width: "100%",
                                    boxSizing: "border-box",
                                    minHeight: 40,
                                    padding: "4px 8px",
                                    borderRadius: theme.radius.sm,
                                    border: "1px solid " + theme.border.strong,
                                    background: theme.bg.base,
                                    color: theme.text.primary,
                                  }}
                                />
                              </label>
                              <label style={{ fontSize: 12 }}>
                                Assist 2
                                <input
                                  type="number"
                                  value={editA2}
                                  onChange={(e: ChangeEvent<HTMLInputElement>) => setEditA2(e.target.value)}
                                  style={{
                                    width: "100%",
                                    boxSizing: "border-box",
                                    minHeight: 40,
                                    padding: "4px 8px",
                                    borderRadius: theme.radius.sm,
                                    border: "1px solid " + theme.border.strong,
                                    background: theme.bg.base,
                                    color: theme.text.primary,
                                  }}
                                />
                              </label>
                            </div>
                          )}
                          {ev.type === "penalty" && (
                            <label style={{ fontSize: 12 }}>
                              Förseelse
                              <input
                                type="text"
                                value={editOffence}
                                onChange={(e: ChangeEvent<HTMLInputElement>) => setEditOffence(e.target.value)}
                                style={{
                                  width: "100%",
                                  boxSizing: "border-box",
                                  minHeight: 40,
                                  padding: "4px 8px",
                                  borderRadius: theme.radius.sm,
                                  border: "1px solid " + theme.border.strong,
                                  background: theme.bg.base,
                                  color: theme.text.primary,
                                }}
                              />
                            </label>
                          )}
                          <div style={{ display: "flex", gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => saveEditEvent(ev.id)}
                              style={{
                                minHeight: 44,
                                padding: "6px 14px",
                                borderRadius: theme.radius.md,
                                border: "none",
                                background: theme.fill.primary,
                                color: theme.text.onPrimary,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              Spara
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              style={{
                                minHeight: 44,
                                padding: "6px 14px",
                                borderRadius: theme.radius.md,
                                border: "1px solid " + theme.border.default,
                                background: theme.bg.elevated,
                                color: theme.text.primary,
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              Avbryt
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {tab === "music" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ fontSize: 18, fontWeight: 700 }}>Klocka</div>
            <div style={cardStyle}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Antal perioder</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
                {([2, 3] as (2 | 3)[]).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => patchState({ numPeriods: n })}
                    style={{ ...btnBase, fontSize: 14, background: numPeriods === n ? theme.fill.primary : theme.bg.subtle, color: numPeriods === n ? theme.text.onPrimary : theme.text.primary }}
                  >
                    {n} perioder
                  </button>
                ))}
              </div>
              {([
                { label: "Periodlängd", now: PERIOD_LEN, text: periodLenText, set: setPeriodLenText, save: savePeriodLen },
                { label: "Paustid", now: pause.length, text: pauseLenText2, set: setPauseLenText2, save: () => { const v = parseMmSs(pauseLenText2); if (v !== null && v > 0) { setPause({ length: v }); setPauseLenText2(""); } } },
                { label: "Förlängning (OT)", now: OT_LEN, text: otLenText, set: setOtLenText, save: saveOtLen },
              ]).map((f) => (
                <div key={f.label} style={{ marginBottom: 10 }}>
                  <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 4 }}>{f.label}: nu {formatClock(f.now)}</div>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6 }}>
                    <input
                      type="text"
                      inputMode="numeric"
                      placeholder="mm:ss"
                      value={f.text}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => f.set(e.target.value)}
                      style={{ minHeight: 48, borderRadius: theme.radius.md, border: "1px solid " + (f.text !== "" && parseMmSs(f.text) === null ? theme.text.danger : theme.border.strong), background: theme.bg.base, color: theme.text.primary, fontSize: 16, padding: "4px 10px" }}
                    />
                    <button type="button" onClick={f.save} style={{ ...btnBase, fontSize: 14 }}>
                      Spara
                    </button>
                  </div>
                </div>
              ))}
              <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 10 }}>Räknar upp eller ner ställs in längst ned på sidan.</div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Hemmalaget försvarar i period 1</div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 8 }}>
                {(["sekretariat", "bortre"] as SideKey[]).map((side) => {
                  const active = homeDefendsP1 === side;
                  return (
                    <button
                      key={side}
                      type="button"
                      onClick={() => patchState({ homeDefendsP1: side })}
                      style={{
                        ...btnBase,
                        fontSize: 14,
                        background: active ? theme.fill.primary : theme.bg.subtle,
                        color: active ? theme.text.onPrimary : theme.text.primary,
                      }}
                    >
                      {SIDE_LABELS[side]}
                    </button>
                  );
                })}
              </div>
            </div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>Musik</div>
            <div style={cardStyle}>
              <div style={{ fontSize: 12, fontWeight: 700, color: theme.text.secondary }}>SPELAR NU (SIMULERAT)</div>
              <div style={{ fontSize: 22, fontWeight: 700, margin: "6px 0" }}>
                {music.playing !== null ? TRACKS[music.playing] : "Tyst"}
              </div>
              {music.cueLabel && <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 8 }}>Senaste trigger: {music.cueLabel}</div>}
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
                <button type="button" onClick={() => setMusic({ playing: music.playing === null ? music.map.paus : null, cueLabel: "Manuellt" })} style={{ ...btnBase }}>
                  {music.playing === null ? "Spela" : "Paus"}
                </button>
                <button type="button" onClick={() => setMusic({ playing: ((music.playing ?? -1) + 1) % TRACKS.length, cueLabel: "Manuellt (nästa)" })} style={{ ...btnBase }}>
                  Nästa
                </button>
                <button
                  type="button"
                  onClick={() => setMusic({ auto: !music.auto })}
                  style={{ ...btnBase, background: music.auto ? theme.fill.primary : theme.bg.subtle, color: music.auto ? theme.text.onPrimary : theme.text.primary }}
                >
                  Auto {music.auto ? "på" : "av"}
                </button>
              </div>
              <div style={{ fontSize: 12, color: theme.text.secondary, marginTop: 8 }}>
                Auto: musiken tystnar när klockan startar och börjar direkt när den stoppas. Vid timeout, mål, utvisning eller periodslut spelas låten för den händelsen, annars paus-musiken.
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Låt per händelse</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {(Object.keys(CUE_LABELS) as CueKey[]).map((k) => (
                  <label key={k} style={{ fontSize: 13, display: "flex", flexDirection: "column", gap: 4 }}>
                    {CUE_LABELS[k]}
                    <select
                      value={String(music.map[k])}
                      onChange={(e: ChangeEvent<HTMLSelectElement>) => setMusic({ map: { ...music.map, [k]: Number(e.target.value) } })}
                      style={{ minHeight: 48, borderRadius: theme.radius.md, border: "1px solid " + theme.border.strong, background: theme.bg.base, color: theme.text.primary, fontSize: 15, padding: "4px 8px" }}
                    >
                      {TRACKS.map((t, i) => (
                        <option key={i} value={String(i)}>{t}</option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Paus: tid och musik</div>
              <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 8 }}>
                Pausen startar automatiskt vid periodslut och musiken går hela pausen. Den tystnar när pausen tar slut eller när nästa period startar.
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 6, marginBottom: 10 }}>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder={"Paustid nu " + formatClock(pause.length) + " (mm:ss)"}
                  value={pauseLenText}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setPauseLenText(e.target.value)}
                  style={{ minHeight: 48, borderRadius: theme.radius.md, border: "1px solid " + theme.border.strong, background: theme.bg.base, color: theme.text.primary, fontSize: 16, padding: "4px 10px" }}
                />
                <button
                  type="button"
                  onClick={() => {
                    const v = parseMmSs(pauseLenText);
                    if (v !== null && v > 0) {
                      setPause({ length: v });
                      setPauseLenText("");
                    }
                  }}
                  style={{ ...btnBase, fontSize: 14 }}
                >
                  Spara paustid
                </button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 8 }}>
                {([
                  { id: "random", label: "Slumpa från hela listan" },
                  { id: "selected", label: "Utvalda låtar" },
                ] as { id: "random" | "selected"; label: string }[]).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setPause({ mode: o.id })}
                    style={{ ...btnBase, fontSize: 14, background: pause.mode === o.id ? theme.fill.primary : theme.bg.subtle, color: pause.mode === o.id ? theme.text.onPrimary : theme.text.primary }}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
              {pause.mode === "selected" && (
                <>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6, marginBottom: 8 }}>
                    {TRACKS.map((t, i) => {
                      const on = pause.selected.includes(i);
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setPause({ selected: on ? pause.selected.filter((x) => x !== i) : [...pause.selected, i] })}
                          style={{ ...btnBase, minHeight: 48, justifyContent: "flex-start", fontSize: 14, background: on ? theme.fill.accentSubtle : theme.bg.subtle }}
                        >
                          {on ? "✓ " + (pause.selected.indexOf(i) + 1) + ". " : ""}{t}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPause({ shuffle: !pause.shuffle })}
                    style={{ ...btnBase, width: "100%", fontSize: 14 }}
                  >
                    {pause.shuffle ? "Ordning: blandad (tryck för i ordning)" : "Ordning: i vald ordning (tryck för blanda)"}
                  </button>
                </>
              )}
            </div>

            <div style={{ ...cardStyle, fontSize: 12, color: theme.text.secondary }}>
              Demo – i verkligheten styrs en högtalare via t.ex. Spotify Connect (kräver Premium) eller en tjänst för offentlig miljö; lokalen behöver STIM/SAMI-licens.
            </div>
          </div>
        )}

        {/* SPEAKER TAB */}
        {tab === "speaker" && pause.active && (
          <div style={{ ...cardStyle, textAlign: "center" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: theme.text.secondary }}>PERIODPAUS</div>
            <div style={{ fontSize: 36, fontWeight: 700, fontFamily: theme.font.mono, fontVariantNumeric: "tabular-nums" }}>Paus – {formatClock(pause.remaining)}</div>
          </div>
        )}

        {tab === "speaker" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={cardStyle}>
              <div style={{ fontSize: 12, fontWeight: 700, color: theme.text.secondary, marginBottom: 6 }}>
                SENASTE UTROP FÖR SPEAKER
              </div>
              <div style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.3 }}>
                {speakerEvents.length > 0
                  ? formatSpeakerText(speakerEvents[0])
                  : "Väntar på nästa mål eller utvisning. Ställning 0–0."}
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary, marginBottom: 8 }}>
                PÅGÅENDE UTVISNINGAR (KVAR PÅ KLOCKAN)
              </div>
              {state.activePenalties.length === 0 ? (
                <div style={{ fontSize: 15, color: theme.text.secondary }}>
                  Spel 5 mot 5 — inga pågående utvisningar.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {state.activePenalties.map((pen) => (
                    <div
                      key={pen.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "10px 12px",
                        borderRadius: theme.radius.lg,
                        background: theme.fill.warningSubtle,
                        border: "1px solid " + theme.border.strong,
                      }}
                    >
                      <div style={{ fontSize: 16, fontWeight: 700 }}>
                        {TEAM_NAMES[pen.team]} #{pen.playerNo === 0 ? "Lag" : pen.playerNo} · {pen.offence}
                      </div>
                      <div
                        style={{
                          fontSize: 22,
                          fontWeight: 700,
                          fontFamily: theme.font.mono,
                          fontVariantNumeric: "tabular-nums",
                          minWidth: "5.4ch",
                          textAlign: "right",
                          color: theme.text.warning,
                        }}
                      >
                        {formatClock(pen.remainingSec)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {speakerEvents.length > 1 && (
              <div style={cardStyle}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary, marginBottom: 8 }}>
                  TIDIGARE UTROP
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {speakerEvents.slice(1, 8).map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        fontSize: 15,
                        paddingBottom: 8,
                        borderBottom: "1px solid " + theme.border.subtle,
                      }}
                    >
                      {formatSpeakerText(ev)}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === "music" && (<div style={cardStyle}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Klocka: räknar upp eller ner</div>
          <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 8 }}>
            Välj som hallens tavla. Bytet ändrar bara visningen, inte speltiden. Händelsetider sparas alltid som speltid i perioden (räknar upp), som i OVR.
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {([
              { id: "down", label: "Räknar ner (20:00 → 00:00)" },
              { id: "up", label: "Räknar upp (00:00 → 20:00)" },
            ] as { id: "down" | "up"; label: string }[]).map((o) => {
              const active = clockMode === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setState((prev) => ({ ...prev, clockMode: o.id }))}
                  style={{
                    ...btnBase,
                    fontSize: 14,
                    background: active ? theme.fill.primary : theme.bg.subtle,
                    color: active ? theme.text.onPrimary : theme.text.primary,
                  }}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>)}

        {/* DEMO SYNC BAR */}
        <div style={cardStyle}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              marginBottom: 8,
              flexWrap: "wrap",
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>
                Förbundssynk (DEMO — ingen riktig sändning)
              </div>
              <div style={{ fontSize: 12, color: theme.text.secondary }}>
                {state.lastSyncText} · Kö: {stats.unsyncedCount} händelser
              </div>
            </div>
            <button
              type="button"
              onClick={() => setState((prev) => ({ ...prev, offlineSim: !prev.offlineSim }))}
              style={{
                minHeight: 40,
                padding: "4px 10px",
                borderRadius: theme.radius.md,
                border: "1px solid " + (state.offlineSim ? theme.text.warning : theme.border.default),
                background: state.offlineSim ? theme.fill.warningSubtle : theme.bg.subtle,
                color: state.offlineSim ? theme.text.warning : theme.text.secondary,
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {state.offlineSim ? "Offline-simulering: PÅ" : "Simulera offline"}
            </button>
          </div>
          <button
            type="button"
            onClick={syncDemoToSif}
            style={{
              ...btnBase,
              width: "100%",
              minHeight: 54,
              background: theme.fill.secondary,
              fontSize: 15,
            }}
          >
            Skicka till förbundet (demo)
          </button>
        </div>
      </div>
    </div>
  );
}
