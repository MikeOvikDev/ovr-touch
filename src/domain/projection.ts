import {
  applyPowerPlayGoal,
  countsShorthanded,
  enqueuePenalty,
  hockeyRulesFromState,
  onIceStrength,
  otherTeam,
  periodOrder,
  type ActivePenalty,
  type PeriodKey,
  type TeamKey,
} from "../matchLogic";
import type { AmendPatch, MatchMeta, PilotEvent } from "./events";
import type { MatchMode } from "./matchMode";
import { lastRegulationPeriod, periodLengthFor, type SeriesRules } from "./seriesRules";

export interface ShootoutAttemptView {
  eventId: string;
  team: TeamKey;
  round: number;
  playerNo: number;
  goalieNo: number;
  result: "goal" | "miss" | "saved";
}

export interface ProjectedMatch {
  mode: MatchMode;
  period: PeriodKey;
  remainingSec: number;
  clockRunning: boolean;
  score: { home: number; away: number };
  penalties: ActivePenalty[];
  events: PilotEvent[];
  effectiveEvents: PilotEvent[];
  firstClockStart: boolean;
  lastStopEventId: string | null;
  lastStartHubSeq: number | null;
  lastStartMonotonicMs: number | null;
  shootoutAttempts: ShootoutAttemptView[];
  shootoutRounds: number;
  homeName: string;
  awayName: string;
  clockInput: "simulated" | "manual";
  rules: SeriesRules;
  matchId: string;
  recoveryPending: boolean;
}

function chronological(events: readonly PilotEvent[]): PilotEvent[] {
  return events.slice().sort((a, b) => {
    const sa = a.hubSeq ?? Number.MAX_SAFE_INTEGER;
    const sb = b.hubSeq ?? Number.MAX_SAFE_INTEGER;
    if (sa !== sb) return sa - sb;
    return a.deviceSeq - b.deviceSeq || a.id.localeCompare(b.id);
  });
}

/** Id som pekas ut av correct/amend/void räknas inte i ursprunglig form. */
export function correctedIds(events: readonly PilotEvent[]): Set<string> {
  const ids = new Set<string>();
  for (const event of events) {
    if (!event.correctsEventId) continue;
    if (event.type === "amend" || event.type === "void") ids.add(event.correctsEventId);
    if (event.type === "clock" && event.clockKind === "correct") ids.add(event.correctsEventId);
  }
  return ids;
}

export function applyAmendVoid(events: readonly PilotEvent[]): PilotEvent[] {
  const ordered = chronological(events);
  const voided = new Set<string>();
  const patches = new Map<string, AmendPatch>();
  for (const event of ordered) {
    if (event.type === "void" && event.correctsEventId) {
      voided.add(event.correctsEventId);
    }
    if (event.type === "amend" && event.correctsEventId && event.patch) {
      const prev = patches.get(event.correctsEventId) ?? {};
      patches.set(event.correctsEventId, { ...prev, ...event.patch });
    }
  }
  const result: PilotEvent[] = [];
  for (const event of ordered) {
    if (event.type === "amend" || event.type === "void") {
      result.push(event);
      continue;
    }
    if (event.type === "clock" && event.clockKind === "correct") {
      result.push(event);
      continue;
    }
    if (voided.has(event.id)) continue;
    const patch = patches.get(event.id);
    result.push(patch ? ({ ...event, ...patch } as PilotEvent) : event);
  }
  return result;
}

function remainingOf(event: PilotEvent, fallback: number): number {
  if (typeof event.remainingSec === "number") return event.remainingSec;
  if (typeof event.toSec === "number") return event.toSec;
  return fallback;
}

function parseElapsed(timeStr: string | undefined, periodLen: number): number | null {
  if (!timeStr) return null;
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(timeStr);
  if (!m) return null;
  const elapsed = Number(m[1]) * 60 + Number(m[2]);
  return Math.max(0, periodLen - elapsed);
}

export function projectMatch(
  log: readonly PilotEvent[],
  rules: SeriesRules,
  meta?: Partial<MatchMeta>
): ProjectedMatch {
  const hockey = hockeyRulesFromState({ otSkaters: rules.otSkaters, hockeyRules: rules });
  const effective = applyAmendVoid(log);
  let mode: MatchMode = "FORBEREDELSE";
  let period: PeriodKey = "P1";
  let remainingSec = rules.periodLenSec;
  let clockRunning = false;
  let firstClockStart = false;
  let lastStopEventId: string | null = null;
  let lastStartHubSeq: number | null = null;
  let lastStartMonotonicMs: number | null = null;
  let recoveryPending = false;
  const penalties: ActivePenalty[] = [];
  let homeGoals = 0;
  let awayGoals = 0;
  const shootoutAttempts: ShootoutAttemptView[] = [];
  let shootoutRounds = rules.shootoutRounds;
  const livePenalties = (): ActivePenalty[] => penalties.map((p) => ({ ...p }));

  for (const event of effective) {
    if (event.type === "amend" || event.type === "void") continue;
    if (event.type === "clock" && event.clockKind === "correct") continue;

    if (event.type === "match_ready" && mode === "FORBEREDELSE") {
      mode = "KLAR_FOR_START";
      continue;
    }
    if (event.type === "match_unready" && mode === "KLAR_FOR_START" && !firstClockStart) {
      mode = "FORBEREDELSE";
      continue;
    }
    if (event.type === "clock") {
      if (event.clockKind === "start") {
        clockRunning = true;
        firstClockStart = true;
        lastStartHubSeq = event.hubSeq ?? lastStartHubSeq;
        lastStartMonotonicMs = Date.parse(event.recordedAt);
        if (mode === "KLAR_FOR_START" || mode === "KLOCKAN_STOPPAD") mode = "KLOCKAN_GAR";
        remainingSec = remainingOf(event, remainingSec);
      } else if (event.clockKind === "stop") {
        clockRunning = false;
        lastStopEventId = event.id;
        remainingSec = remainingOf(event, remainingSec);
        if (event.reason === "recovery") recoveryPending = false;
        if (mode === "KLOCKAN_GAR") mode = "KLOCKAN_STOPPAD";
      } else if (event.clockKind === "tick" || event.clockKind === "adjust") {
        remainingSec = remainingOf(event, remainingSec);
      }
      continue;
    }
    if (event.type === "pause" && mode === "KLOCKAN_STOPPAD") {
      mode = "PERIODPAUS";
      clockRunning = false;
      continue;
    }
    if (event.type === "period_advance" && mode === "PERIODPAUS") {
      const order = periodOrder(rules.numPeriods);
      const idx = order.indexOf(period);
      const next: PeriodKey = event.nextPeriod ?? order[idx + 1] ?? period;
      period = next;
      remainingSec = periodLengthFor(period, rules);
      mode = "KLOCKAN_STOPPAD";
      continue;
    }
    if (event.period) period = event.period;
    if (event.type === "shootout_start" && mode === "KLOCKAN_STOPPAD") {
      mode = "SHOOTOUT";
      clockRunning = false;
      shootoutRounds = event.rounds ?? rules.shootoutRounds;
      continue;
    }
    if (event.type === "shootout_attempt" && mode === "SHOOTOUT" && event.team && event.result) {
      shootoutAttempts.push({
        eventId: event.id,
        team: event.team,
        round: event.round ?? shootoutAttempts.length + 1,
        playerNo: event.playerNo ?? 0,
        goalieNo: event.goalieNo ?? 0,
        result: event.result,
      });
      continue;
    }
    if (event.type === "match_end") {
      mode = "AVSLUTAD";
      clockRunning = false;
      continue;
    }
    if (event.type === "penalty" && event.team) {
      const minutes = event.minutes ?? 2;
      const offsetting = event.offsetting === true;
      const sh = offsetting ? false : countsShorthanded(minutes);
      const next = enqueuePenalty(
        livePenalties(),
        {
          id: "pen_" + event.id,
          eventId: event.id,
          team: event.team,
          playerNo: event.playerNo ?? 0,
          minutes,
          offence: event.offenceCode ?? "OTHER_RULE",
          remainingSec: minutes * 60,
          countsShorthanded: sh,
        },
        hockey
      );
      penalties.length = 0;
      penalties.push(...next);
      continue;
    }
    if (event.type === "goal" && event.team) {
      if (event.team === "home") homeGoals += 1;
      else awayGoals += 1;
      const after = applyPowerPlayGoal(livePenalties(), event.team, event.period ?? period, hockey);
      penalties.length = 0;
      penalties.push(...after);
      if ((event.period ?? period) === "OT" && rules.overtimeEnabled) {
        // Sudden death: matchen avgörs, men match_end krävs för AVSLUTAD.
      }
      continue;
    }
  }

  if (rules.shootoutWinnerGoalCounts && mode === "AVSLUTAD") {
    const winner = shootoutWinner(shootoutAttempts, shootoutRounds, rules.shootoutSuddenDeath);
    if (winner === "home") homeGoals += 1;
    if (winner === "away") awayGoals += 1;
  }

  return {
    mode,
    period,
    remainingSec,
    clockRunning,
    score: { home: homeGoals, away: awayGoals },
    penalties: livePenalties(),
    events: chronological(log),
    effectiveEvents: effective,
    firstClockStart,
    lastStopEventId,
    lastStartHubSeq,
    lastStartMonotonicMs,
    shootoutAttempts,
    shootoutRounds,
    homeName: meta?.homeName ?? "Hemmalaget",
    awayName: meta?.awayName ?? "Bortalaget",
    clockInput: meta?.clockInput ?? "simulated",
    rules,
    matchId: meta?.matchId ?? log[0]?.matchId ?? "demo",
    recoveryPending,
  };
}

export function shootoutWinner(
  attempts: readonly ShootoutAttemptView[],
  rounds: number,
  suddenDeath: boolean
): TeamKey | null {
  const home = attempts.filter((a) => a.team === "home");
  const away = attempts.filter((a) => a.team === "away");
  const homeGoals = home.filter((a) => a.result === "goal").length;
  const awayGoals = away.filter((a) => a.result === "goal").length;
  const paired = Math.min(home.length, away.length);
  if (paired < rounds) {
    const remainingHome = rounds - home.length;
    const remainingAway = rounds - away.length;
    if (homeGoals > awayGoals + remainingAway) return "home";
    if (awayGoals > homeGoals + remainingHome) return "away";
    return null;
  }
  if (home.length === away.length && home.length >= rounds) {
    if (homeGoals !== awayGoals) return homeGoals > awayGoals ? "home" : "away";
    if (!suddenDeath) return null;
    return null;
  }
  if (home.length !== away.length && home.length > rounds && away.length >= rounds) {
    if (homeGoals !== awayGoals) return homeGoals > awayGoals ? "home" : "away";
  }
  return null;
}

export function matchCanContinueAfterPeriod(
  period: PeriodKey,
  score: { home: number; away: number },
  rules: SeriesRules
): boolean {
  const last = lastRegulationPeriod(rules);
  if (period !== last && period !== "OT") return true;
  if (period === last) {
    if (score.home !== score.away) return false;
    return rules.overtimeEnabled || rules.shootoutEnabled;
  }
  return rules.shootoutEnabled;
}

export function isMatchDecidedInRegulation(
  period: PeriodKey,
  remainingSec: number,
  score: { home: number; away: number },
  rules: SeriesRules
): boolean {
  if (remainingSec > 0) return false;
  const last = lastRegulationPeriod(rules);
  if (period === last && score.home !== score.away) return true;
  if (period === last && score.home === score.away && !rules.overtimeEnabled && !rules.shootoutEnabled) {
    return true;
  }
  if (period === "OT" && score.home !== score.away) return true;
  return false;
}

export function onIceAt(projection: ProjectedMatch): { home: number; away: number } {
  return onIceStrength(projection.period, projection.penalties, projection.rules);
}

export function scoringTeamHasPowerPlay(team: TeamKey, projection: ProjectedMatch): boolean {
  const strength = onIceAt(projection);
  return team === "home" ? strength.home > strength.away : strength.away > strength.home;
}

export function teamName(team: TeamKey, projection: ProjectedMatch): string {
  return team === "home" ? projection.homeName : projection.awayName;
}

export { otherTeam, parseElapsed };
