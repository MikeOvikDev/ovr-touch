import {
  DEFAULT_HOCKEY_RULES,
  hockeyRulesFromState,
  type HockeyRulesConfig,
} from "./rulesConfig";

export type TeamKey = "home" | "away";
export type PeriodKey = "P1" | "P2" | "P3" | "OT";
export type SideKey = "sekretariat" | "bortre";
export type RoleKey = "tidtagare" | "ovr" | "speaker" | "boxSekretariat" | "boxBortre";
export type { HockeyRulesConfig };
export { DEFAULT_HOCKEY_RULES, hockeyRulesFromState };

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

/**
 * Samma behörighet som för klockan: bara tidtagare och OVR får styra tiden.
 * Saknad roll ger ingen behörighet. Rollen fylls inte i tyst.
 */
export function canControlClock(role: RoleKey | null | undefined): boolean {
  return role === "tidtagare" || role === "ovr";
}

/**
 * Räknar fram om klockan gick utifrån loggen. Händelserna ligger med den senaste först.
 * En korrigerad start eller ett korrigerat stopp räknas inte. Tick, justering och
 * signalbyte ändrar inte gångläget. Tom logg betyder att klockan stod.
 */
export function deriveClockRunningFromLog(events: readonly MatchEvent[]): boolean {
  const corrected = new Set<string>();
  for (const event of events) {
    if (event.type === "clock" && event.clockKind === "correct" && event.correctsEventId) {
      corrected.add(event.correctsEventId);
    }
  }
  for (const event of events) {
    if (event.type !== "clock" || event.clockKind === "correct") continue;
    if (corrected.has(event.id)) continue;
    if (event.clockKind === "start") return true;
    if (event.clockKind === "stop") return false;
  }
  return false;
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
  /** Saknas i äldre lägen och räknas då som pågående. */
  serving?: boolean;
  /** Ordning när utvisningen lades in. Används vid lika tid kvar. */
  assessedSeq?: number;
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
  /** `manuell` när klocksignal saknas. Visas som `klocka: manuell`. */
  clockSource?: "manuell" | "simulerad";
  clockKind?: "start" | "stop" | "tick" | "adjust" | "signal_lost" | "signal_restored" | "correct";
  /** Pekar på den klockhändelse som rättelsen gäller. Originalet ligger kvar. */
  correctsEventId?: string;
  /** Roll som registrerade rättelsen. Bara roll, inga namn. */
  actorRole?: RoleKey;
  /** Tidpunkt från en injicerad klocka, så att omspelning blir deterministisk. */
  recordedAt?: string;
  /** `recovery` när stoppet loggas för att klockan gick vid omladdning. */
  reason?: "recovery";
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

export function isPenaltyServing(penalty: ActivePenalty): boolean {
  return penalty.serving !== false;
}

export function servingShorthandedCount(penalties: ActivePenalty[], team: TeamKey): number {
  return penalties.filter((p) => p.team === team && p.countsShorthanded && isPenaltyServing(p)).length;
}

export function baseSkatersForPeriod(period: PeriodKey, rules: HockeyRulesConfig = DEFAULT_HOCKEY_RULES): number {
  return period === "OT" ? rules.otSkaters : rules.regulationSkaters;
}

/**
 * Numerär på isen.
 * Ett lag går aldrig under minSkaters. I 3 mot 3 och vid behov i 4 mot 4
 * lägger motståndaren till utespelare så att fördelen består (Regel 84.3 / 26).
 */
export function onIceStrength(
  period: PeriodKey,
  penalties: ActivePenalty[],
  rules: HockeyRulesConfig = DEFAULT_HOCKEY_RULES
): { home: number; away: number } {
  const base = baseSkatersForPeriod(period, rules);
  const homeSh = Math.min(rules.maxServingPerTeam, servingShorthandedCount(penalties, "home"));
  const awaySh = Math.min(rules.maxServingPerTeam, servingShorthandedCount(penalties, "away"));
  const homeRaw = base - homeSh;
  const awayRaw = base - awaySh;
  let home = Math.max(rules.minSkaters, homeRaw);
  let away = Math.max(rules.minSkaters, awayRaw);
  if (homeRaw < rules.minSkaters) away += rules.minSkaters - homeRaw;
  if (awayRaw < rules.minSkaters) home += rules.minSkaters - awayRaw;
  return { home, away };
}

export function isTeamShorthanded(
  team: TeamKey,
  period: PeriodKey,
  penalties: ActivePenalty[],
  rules: HockeyRulesConfig = DEFAULT_HOCKEY_RULES
): boolean {
  const strength = onIceStrength(period, penalties, rules);
  return team === "home" ? strength.home < strength.away : strength.away < strength.home;
}

/**
 * Spelsituation för det målskjutande laget.
 * Bara pågående utvisningar räknas. Köade utvisningar påverkar inte numerären.
 */
export function computeGameSituation(
  scoringTeam: TeamKey,
  penalties: ActivePenalty[],
  options?: { period?: PeriodKey; rules?: HockeyRulesConfig }
): string {
  const period = options?.period ?? "P1";
  const rules = options?.rules ?? DEFAULT_HOCKEY_RULES;
  const strength = onIceStrength(period, penalties, rules);
  const diff = scoringTeam === "home" ? strength.home - strength.away : strength.away - strength.home;
  if (diff === 0) return "EQ";
  if (diff === 1) return "PP1";
  if (diff >= 2) return "PP2";
  if (diff === -1) return "SH1";
  return "SH2";
}

function nextAssessedSeq(penalties: ActivePenalty[]): number {
  return penalties.reduce((max, p) => Math.max(max, p.assessedSeq ?? 0), 0) + 1;
}

function startQueuedForTeam(
  penalties: ActivePenalty[],
  team: TeamKey,
  rules: HockeyRulesConfig
): ActivePenalty[] {
  const next = penalties.map((p) => ({ ...p }));
  while (servingShorthandedCount(next, team) < rules.maxServingPerTeam) {
    const queued = next
      .filter((p) => p.team === team && p.countsShorthanded && !isPenaltyServing(p))
      .sort((a, b) => (a.assessedSeq ?? 0) - (b.assessedSeq ?? 0));
    const first = queued[0];
    if (!first) break;
    const idx = next.findIndex((p) => p.id === first.id);
    if (idx < 0) break;
    next[idx] = { ...next[idx], serving: true };
  }
  return next;
}

export function startQueuedPenalties(
  penalties: ActivePenalty[],
  rules: HockeyRulesConfig = DEFAULT_HOCKEY_RULES
): ActivePenalty[] {
  return startQueuedForTeam(startQueuedForTeam(penalties, "home", rules), "away", rules);
}

/** Lägger in en utvisning. Den tredje numerära utvisningen köas tills en pågående tar slut. */
export function enqueuePenalty(
  penalties: ActivePenalty[],
  penalty: ActivePenalty,
  rules: HockeyRulesConfig = DEFAULT_HOCKEY_RULES
): ActivePenalty[] {
  const assessedSeq = penalty.assessedSeq ?? nextAssessedSeq(penalties);
  const servingNow = servingShorthandedCount(penalties, penalty.team);
  const queued = penalty.countsShorthanded && servingNow >= rules.maxServingPerTeam;
  return [
    ...penalties,
    {
      ...penalty,
      assessedSeq,
      serving: !queued,
    },
  ];
}

/**
 * Låter pågående utvisningar följa speltiden.
 * Köade utvisningar står still. När en pågående tar slut startar nästa i kön.
 */
export function advancePenalties(
  penalties: ActivePenalty[],
  deltaSec: number,
  rules: HockeyRulesConfig = DEFAULT_HOCKEY_RULES
): ActivePenalty[] {
  if (deltaSec === 0) return penalties.map((p) => ({ ...p }));
  if (deltaSec < 0) {
    // Bakåtjustering lägger bara tillbaka tid på utvisningar som fortfarande finns kvar.
    // En utvisning som redan gått ut är borttagen ur listan och väcks inte till liv.
    return penalties.map((p) =>
      isPenaltyServing(p)
        ? { ...p, remainingSec: Math.min(p.minutes * 60, p.remainingSec - deltaSec) }
        : { ...p }
    );
  }

  let remaining = deltaSec;
  let current = startQueuedPenalties(
    penalties.map((p) => ({ ...p, serving: isPenaltyServing(p) })),
    rules
  );

  while (remaining > 0) {
    const serving = current.filter((p) => isPenaltyServing(p) && p.remainingSec > 0);
    if (serving.length === 0) break;
    const step = Math.min(remaining, ...serving.map((p) => p.remainingSec));
    current = current.map((p) =>
      isPenaltyServing(p) ? { ...p, remainingSec: p.remainingSec - step } : p
    );
    remaining -= step;
    const expiredTeams = new Set(
      current.filter((p) => isPenaltyServing(p) && p.remainingSec <= 0).map((p) => p.team)
    );
    current = current.filter((p) => !(isPenaltyServing(p) && p.remainingSec <= 0));
    for (const team of expiredTeams) {
      current = startQueuedForTeam(current, team, rules);
    }
  }
  return current;
}

function compareMinorCancel(a: ActivePenalty, b: ActivePenalty): number {
  if (a.remainingSec !== b.remainingSec) return a.remainingSec - b.remainingSec;
  return (a.assessedSeq ?? 0) - (b.assessedSeq ?? 0);
}

/**
 * Powerplaymål: om laget som släpper in målet är i numerärt underläge
 * upphör den pågående mindre utvisningen med minst tid kvar.
 * Större straff påverkas inte. Därefter kan en köad utvisning starta.
 */
export function applyPowerPlayGoal(
  penalties: ActivePenalty[],
  scoringTeam: TeamKey,
  period: PeriodKey,
  rules: HockeyRulesConfig = DEFAULT_HOCKEY_RULES
): ActivePenalty[] {
  if (!rules.ppGoalCancelsMinor) return penalties.map((p) => ({ ...p }));
  const conceding = otherTeam(scoringTeam);
  if (!isTeamShorthanded(conceding, period, penalties, rules)) {
    return penalties.map((p) => ({ ...p }));
  }
  const minors = penalties
    .filter(
      (p) =>
        p.team === conceding &&
        isPenaltyServing(p) &&
        p.countsShorthanded &&
        p.minutes === 2
    )
    .sort(compareMinorCancel);
  const cancel = minors[0];
  if (!cancel) return penalties.map((p) => ({ ...p }));
  const next = penalties.filter((p) => p.id !== cancel.id).map((p) => ({ ...p }));
  return startQueuedForTeam(next, conceding, rules);
}

export function releasePenalty(
  penalties: ActivePenalty[],
  penId: string,
  rules: HockeyRulesConfig = DEFAULT_HOCKEY_RULES
): ActivePenalty[] {
  const target = penalties.find((p) => p.id === penId);
  const next = penalties.filter((p) => p.id !== penId).map((p) => ({ ...p }));
  if (!target) return next;
  return startQueuedForTeam(next, target.team, rules);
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

export function tickActivePenalties(
  penalties: ActivePenalty[],
  rules: HockeyRulesConfig = DEFAULT_HOCKEY_RULES
): ActivePenalty[] {
  return advancePenalties(penalties, 1, rules);
}

/**
 * När klockan justeras följer pågående utvisningar med samma delta.
 * delta > 0 betyder att återstående periodtid minskar.
 * Köade utvisningar står still tills de startar.
 */
export function adjustPenaltiesForClockDelta(
  penalties: ActivePenalty[],
  delta: number,
  rules: HockeyRulesConfig = DEFAULT_HOCKEY_RULES
): ActivePenalty[] {
  return advancePenalties(penalties, delta, rules);
}

export function tickMatchClock(
  clockSec: number,
  penalties: ActivePenalty[],
  rules: HockeyRulesConfig = DEFAULT_HOCKEY_RULES
): { clockSec: number; activePenalties: ActivePenalty[] } {
  if (clockSec <= 0) {
    return { clockSec, activePenalties: penalties };
  }
  return {
    clockSec: clockSec - 1,
    activePenalties: advancePenalties(penalties, 1, rules),
  };
}

export function applyElapsedClock(
  clockSec: number,
  penalties: ActivePenalty[],
  elapsedSec: number,
  rules: HockeyRulesConfig = DEFAULT_HOCKEY_RULES
): { clockSec: number; activePenalties: ActivePenalty[] } {
  if (clockSec <= 0 || elapsedSec <= 0) {
    return { clockSec, activePenalties: penalties };
  }
  const applied = Math.min(clockSec, elapsedSec);
  return {
    clockSec: clockSec - applied,
    activePenalties: advancePenalties(penalties, applied, rules),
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
      const team =
        ev.team === "home" || ev.team === "away"
          ? ev.team
          : ev.side
            ? attackingTeam(ev.side, ev.period, homeDefendsP1, numPeriods, otHomeDefends)
            : ev.team;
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
  if (ev.type === "shot" && (ev.team === "home" || ev.team === "away")) return ev.team;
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
    const mark = ev.clockSource === "manuell" ? " klocka: manuell." : "";
    if (ev.clockKind === "start") return "Klocka startad, tid " + ev.timeStr + "." + mark;
    if (ev.clockKind === "stop" && ev.reason === "recovery") {
      return "Klocka stoppad efter omladdning, tid " + ev.timeStr + "." + mark;
    }
    if (ev.clockKind === "stop") return "Klocka stoppad, tid " + ev.timeStr + "." + mark;
    if (ev.clockKind === "tick") return "Klocktick, tid " + ev.timeStr + "." + mark;
    if (ev.clockKind === "signal_lost") return "Klocksignal saknas – manuell tid.";
    if (ev.clockKind === "signal_restored") return "Klocksignal åter.";
    if (ev.clockKind === "correct") {
      return (
        "Korrigering av klockhändelse (speltid) " +
        elapsedTimeStr(ev.period, ev.fromSec ?? 0, lengths) +
        " → " +
        elapsedTimeStr(ev.period, ev.toSec ?? 0, lengths) +
        "." +
        mark
      );
    }
    return (
      "Klocka justerad (speltid) " +
      elapsedTimeStr(ev.period, ev.fromSec ?? 0, lengths) +
      " → " +
      elapsedTimeStr(ev.period, ev.toSec ?? 0, lengths) +
      "." +
      mark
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
