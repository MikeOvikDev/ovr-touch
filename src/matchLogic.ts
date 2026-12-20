export type TeamKey = "home" | "away";
export type PeriodKey = "P1" | "P2" | "P3" | "OT";
export type SideKey = "sekretariat" | "bortre";
export type RoleKey = "tidtagare" | "ovr" | "speaker" | "boxSekretariat" | "boxBortre";

export const SIDE_LABELS: Record<SideKey, string> = {
  sekretariat: "Sida vid sekretariatet",
  bortre: "Bortre sidan",
};

export const TEAM_NAMES: Record<TeamKey, string> = {
  home: "Hemmalaget",
  away: "Bortalaget",
};

export interface RoleInfo {
  id: RoleKey;
  title: string;
  body: string;
  inApp: string;
}

export const ROLES: RoleInfo[] = [
  {
    id: "tidtagare",
    title: "Tidtagare",
    body: "Tidtagaren sköter matchklockan, samma tid som hallens Westerstrand-tavla. Du startar och stoppar klockan vid tekning, mål, utvisning och periodslut. Du håller också koll på perioder och pauser.",
    inApp: "I appen styr du klockan, byter period och justerar tiden om tavlan och protokollet skiljer sig.",
  },
  {
    id: "ovr",
    title: "Statistik / OVR",
    body: "Statistikföraren skriver matchrapporten. Där ingår mål, assist, utvisningar, laguppställningar och skott på mål. Rapporten ska stämma med det som händer på isen.",
    inApp: "I appen registrerar du mål och utvisningar, sköter laguppställningen och ser loggen. Skotten kommer från båsen och räknas om till rätt lag.",
  },
  {
    id: "speaker",
    title: "Speaker",
    body: "Speakern berättar för publiken vad som händer: mål, utvisningar och pauser. Speakern sköter också ljudet i hallen, till exempel via Spotify, Bluetooth eller annan musikanläggning.",
    inApp: "I appen ser du senaste utropet, pågående utvisningar och den simulerade musikpanelen.",
  },
  {
    id: "boxSekretariat",
    title: "Utvisningsbåsansvarig · sekretariatet",
    body: "Du är en av två utvisningsbåsansvariga och sitter i båset på sidan vid sekretariatet. Du tar emot utvisade spelare i ditt bås och ser till att de kommer in och ut i rätt tid. Du räknar också varje skott mot målet på din sida av isen.",
    inApp: "I appen trycker du +1 skott mot målet på vår sida. Appen räknar om skottet till rätt lag utifrån vilken ände lagen försvarar i perioden.",
  },
  {
    id: "boxBortre",
    title: "Utvisningsbåsansvarig · bortre sidan",
    body: "Du är en av två utvisningsbåsansvariga och sitter i båset på bortre sidan, mittemot sekretariatet. Du tar emot utvisade spelare i ditt bås och ser till att de kommer in och ut i rätt tid. Du räknar också varje skott mot målet på din sida av isen.",
    inApp: "I appen trycker du +1 skott mot målet på vår sida. Appen räknar om skottet till rätt lag utifrån vilken ände lagen försvarar i perioden.",
  },
];

export function oppositeSide(side: SideKey): SideKey {
  return side === "sekretariat" ? "bortre" : "sekretariat";
}

export function otherTeam(team: TeamKey): TeamKey {
  return team === "home" ? "away" : "home";
}

export function periodOrder(numPeriods: 2 | 3): PeriodKey[] {
  return numPeriods === 3 ? ["P1", "P2", "P3", "OT"] : ["P1", "P2", "OT"];
}

/** Home team defends this side. Ends flip every period; OT counts as a new period unless overridden. */
export function homeDefendsSide(
  period: PeriodKey,
  homeDefendsP1: SideKey,
  numPeriods: 2 | 3,
  otHomeDefends?: SideKey | null
): SideKey {
  if (period === "OT" && otHomeDefends) return otHomeDefends;
  const idx = periodOrder(numPeriods).indexOf(period);
  const flipped = idx > 0 && idx % 2 === 1;
  return flipped ? oppositeSide(homeDefendsP1) : homeDefendsP1;
}

export function defendingTeam(
  side: SideKey,
  period: PeriodKey,
  homeDefendsP1: SideKey,
  numPeriods: 2 | 3,
  otHomeDefends?: SideKey | null
): TeamKey {
  return homeDefendsSide(period, homeDefendsP1, numPeriods, otHomeDefends) === side ? "home" : "away";
}

export function attackingTeam(
  side: SideKey,
  period: PeriodKey,
  homeDefendsP1: SideKey,
  numPeriods: 2 | 3,
  otHomeDefends?: SideKey | null
): TeamKey {
  return otherTeam(defendingTeam(side, period, homeDefendsP1, numPeriods, otHomeDefends));
}

export function sideForRole(role: RoleKey): SideKey | null {
  if (role === "boxSekretariat") return "sekretariat";
  if (role === "boxBortre") return "bortre";
  return null;
}

/** Standardlängd för en ordinarie period, i sekunder. */
export const DEFAULT_PERIOD_LEN = 20 * 60;
/** Standardlängd för förlängning, i sekunder. */
export const DEFAULT_OT_LEN = 5 * 60;

export interface ActivePenalty {
  id: string;
  eventId: string;
  team: TeamKey;
  playerNo: number;
  minutes: number;
  offence: string;
  remainingSec: number;
  countsShorthanded: boolean;
}

export interface MatchEvent {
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
  /** Saknas i prototypens äldre händelser. Aktuell version sätts av uppcastern. */
  schemaversion?: number;
}

export interface PeriodLengths {
  periodLen: number;
  otLen: number;
}

export const DEFAULT_PERIOD_LENGTHS: PeriodLengths = {
  periodLen: DEFAULT_PERIOD_LEN,
  otLen: DEFAULT_OT_LEN,
};

export const PENALTY_MINUTES = [
  { min: 2, label: "2 min", sh: true },
  { min: 5, label: "5 min", sh: true },
  { min: 10, label: "10 min", sh: false },
  { min: 20, label: "20 min GM", sh: false },
] as const;

export function periodLengthsFromState(state: {
  periodLen?: number;
  otLen?: number;
}): PeriodLengths {
  return {
    periodLen: state.periodLen ?? DEFAULT_PERIOD_LEN,
    otLen: state.otLen ?? DEFAULT_OT_LEN,
  };
}

export function periodLengthSec(period: PeriodKey, lengths: PeriodLengths = DEFAULT_PERIOD_LENGTHS): number {
  return period === "OT" ? lengths.otLen : lengths.periodLen;
}

export function formatClock(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

export function parseMmSs(v: string): number | null {
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(v.trim());
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

/** Speltid i perioden, räknad upp från 00:00, som i OVR. */
export function elapsedTimeStr(
  period: PeriodKey,
  remainingSec: number,
  lengths: PeriodLengths = DEFAULT_PERIOD_LENGTHS
): string {
  const total = periodLengthSec(period, lengths);
  const elapsed = Math.max(0, total - remainingSec);
  return formatClock(elapsed);
}

export function displayedClockSec(
  remainingSec: number,
  period: PeriodKey,
  clockMode: "down" | "up",
  lengths: PeriodLengths = DEFAULT_PERIOD_LENGTHS
): number {
  return clockMode === "down" ? remainingSec : periodLengthSec(period, lengths) - remainingSec;
}

export function remainingFromDisplayed(
  shownSec: number,
  period: PeriodKey,
  clockMode: "down" | "up",
  lengths: PeriodLengths = DEFAULT_PERIOD_LENGTHS
): number {
  return clockMode === "down" ? shownSec : periodLengthSec(period, lengths) - shownSec;
}

export function countsShorthanded(minutes: number): boolean {
  const meta = PENALTY_MINUTES.find((m) => m.min === minutes);
  return meta ? meta.sh : true;
}

/**
 * Spelsituation för det målskjutande laget.
 * Samma förenkling som prototypen: högst två utvisningar räknas, och 5 mot 5 är utgångsläget.
 */
export function computeGameSituation(scoringTeam: TeamKey, penalties: ActivePenalty[]): string {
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

/** Sidan där målet skjuts: motståndarens försvarssida. */
export function goalAttackedSide(
  scoringTeam: TeamKey,
  period: PeriodKey,
  homeDefendsP1: SideKey,
  numPeriods: 2 | 3,
  otHomeDefends?: SideKey | null
): SideKey {
  const homeSide = homeDefendsSide(period, homeDefendsP1, numPeriods, otHomeDefends);
  if (scoringTeam === "home") return oppositeSide(homeSide);
  return homeSide;
}

export function tickActivePenalties(penalties: ActivePenalty[]): ActivePenalty[] {
  return penalties
    .map((p) => ({ ...p, remainingSec: p.remainingSec - 1 }))
    .filter((p) => p.remainingSec > 0);
}

/**
 * När klockan justeras följer utvisningarna med samma delta.
 * delta > 0 betyder att återstående periodtid minskar.
 */
export function adjustPenaltiesForClockDelta(penalties: ActivePenalty[], delta: number): ActivePenalty[] {
  return penalties
    .map((p) => ({ ...p, remainingSec: Math.min(p.minutes * 60, p.remainingSec - delta) }))
    .filter((p) => p.remainingSec > 0);
}

export function tickMatchClock(
  clockSec: number,
  penalties: ActivePenalty[]
): { clockSec: number; activePenalties: ActivePenalty[] } {
  if (clockSec <= 0) {
    return { clockSec, activePenalties: penalties };
  }
  return {
    clockSec: clockSec - 1,
    activePenalties: tickActivePenalties(penalties),
  };
}

export function clockAfterPeriodChange(
  period: PeriodKey,
  lengths: PeriodLengths = DEFAULT_PERIOD_LENGTHS
): number {
  return periodLengthSec(period, lengths);
}

export function clockAfterPeriodLenChange(
  period: PeriodKey,
  clockSec: number,
  oldLen: number,
  newLen: number
): number {
  if (period === "OT") return clockSec;
  return clockSec === oldLen ? newLen : Math.min(clockSec, newLen);
}

export function clockAfterOtLenChange(
  period: PeriodKey,
  clockSec: number,
  oldLen: number,
  newLen: number
): number {
  if (period !== "OT") return clockSec;
  return clockSec === oldLen ? newLen : Math.min(clockSec, newLen);
}

export function isMatchEndingPeriod(period: PeriodKey, numPeriods: 2 | 3): boolean {
  return period === "OT" || period === (numPeriods === 2 ? "P2" : "P3");
}

export interface MatchStats {
  homeGoals: number;
  awayGoals: number;
  homeShots: number;
  awayShots: number;
  shotsByPeriod: Record<PeriodKey, { home: number; away: number }>;
  unsyncedCount: number;
}

export function computeMatchStats(
  events: MatchEvent[],
  homeDefendsP1: SideKey,
  numPeriods: 2 | 3,
  otHomeDefends: SideKey | null
): MatchStats {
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
  for (const ev of events) {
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
      const team = ev.side ? attackingTeam(ev.side, ev.period, homeDefendsP1, numPeriods, otHomeDefends) : ev.team;
      if (team === "home") {
        homeShots += 1;
        shotsByPeriod[ev.period].home += 1;
      } else {
        awayShots += 1;
        shotsByPeriod[ev.period].away += 1;
      }
    }
  }
  const unsyncedCount = events.filter((e) => !e.synced).length;
  return { homeGoals, awayGoals, homeShots, awayShots, shotsByPeriod, unsyncedCount };
}

export function resolvedShotTeam(
  ev: MatchEvent,
  homeDefendsP1: SideKey,
  numPeriods: 2 | 3,
  otHomeDefends: SideKey | null
): TeamKey {
  if (ev.type === "goal") return ev.team;
  if (ev.side) {
    return attackingTeam(ev.side, ev.period, homeDefendsP1, numPeriods, otHomeDefends);
  }
  return ev.team;
}

export function shotsAgainstSide(
  events: MatchEvent[],
  side: SideKey,
  homeDefendsP1: SideKey,
  numPeriods: 2 | 3,
  otHomeDefends: SideKey | null,
  period?: PeriodKey
): number {
  return events.filter((e) => {
    if (e.type !== "shot" && e.type !== "goal") return false;
    if (period && e.period !== period) return false;
    if (e.side) return e.side === side;
    if (e.type !== "goal") return false;
    const defended = homeDefendsSide(e.period, homeDefendsP1, numPeriods, otHomeDefends);
    const attacked = e.team === "home" ? oppositeSide(defended) : defended;
    return attacked === side;
  }).length;
}

export function formatSpeakerText(
  ev: MatchEvent,
  lengths: PeriodLengths = DEFAULT_PERIOD_LENGTHS
): string {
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
    return (
      "Klocka justerad (speltid) " +
      elapsedTimeStr(ev.period, ev.fromSec ?? 0, lengths) +
      " → " +
      elapsedTimeStr(ev.period, ev.toSec ?? 0, lengths) +
      "."
    );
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
