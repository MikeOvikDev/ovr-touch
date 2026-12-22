import {
  applyPowerPlayGoal,
  countsShorthanded,
  enqueuePenalty,
  hockeyRulesFromState,
  onIceStrength,
  otherTeam,
  type ActivePenalty,
  type PeriodKey,
  type TeamKey,
} from "../matchLogic";
import { OFFENCE_LABELS_SV } from "./codes";
import type { PilotEvent } from "./events";
import { applyAmendVoid } from "./projection";
import { lastRegulationPeriod, periodLengthFor, type SeriesRules } from "./seriesRules";

export interface DerivedAnnouncement {
  announcementKey: string;
  text: string;
  priority: 1 | 2 | 3 | 4;
  sourceEventId?: string;
  acked: boolean;
}

export interface AnnouncementQueue {
  items: DerivedAnnouncement[];
  unread: DerivedAnnouncement[];
}

const PERIOD_NAME: Record<PeriodKey, string> = {
  P1: "första perioden",
  P2: "andra perioden",
  P3: "tredje perioden",
  OT: "förlängningen",
};

function names(meta: { homeName: string; awayName: string }, team: TeamKey): string {
  return team === "home" ? meta.homeName : meta.awayName;
}

function remainingFromEvent(event: PilotEvent, fallback: number): number {
  if (typeof event.remainingSec === "number") return event.remainingSec;
  if (typeof event.toSec === "number") return event.toSec;
  return fallback;
}

function scoreOf(events: PilotEvent[]): { home: number; away: number } {
  let home = 0;
  let away = 0;
  for (const event of events) {
    if (event.type !== "goal" || !event.team) continue;
    if (event.team === "home") home += 1;
    else away += 1;
  }
  return { home, away };
}

function oneMinuteText(
  period: PeriodKey,
  score: { home: number; away: number },
  rules: SeriesRules
): string {
  const last = lastRegulationPeriod(rules);
  if (period === "OT") {
    return rules.shootoutEnabled
      ? "Nu återstår 1 minut av förlängningen."
      : "Nu återstår 1 minut av matchen.";
  }
  if (period === last) {
    if (!rules.overtimeEnabled) return "Nu återstår 1 minut av matchen.";
    if (score.home !== score.away) return "Nu återstår 1 minut av matchen.";
    return "Nu återstår 1 minut av perioden.";
  }
  return "Nu återstår 1 minut av perioden.";
}

function goalText(event: PilotEvent, score: { home: number; away: number }, meta: { homeName: string; awayName: string }): string {
  const lag = names(meta, event.team ?? "home");
  const assists =
    event.assist1 && event.assist2
      ? " och genom assist av nr " + event.assist1 + " och nr " + event.assist2
      : event.assist1
        ? " och genom assist av nr " + event.assist1
        : "";
  const extra = (event.gs === "PP1" || event.gs === "PP2" ? " i powerplay" : "") + (event.eng ? " i tom bur" : "");
  return (
    lag +
    " gör mål till " +
    score.home +
    "-" +
    score.away +
    extra +
    " efter ett mål av nr " +
    (event.playerNo ?? "?") +
    assists +
    ". Tid " +
    (event.timeStr ?? "") +
    " i " +
    PERIOD_NAME[event.period ?? "P1"] +
    "."
  );
}

function penaltyText(event: PilotEvent, meta: { homeName: string; awayName: string }): string {
  const lag = names(meta, event.team ?? "home");
  const brott = event.offenceCode ? OFFENCE_LABELS_SV[event.offenceCode] : "annat regelbrott";
  if (event.playerNo === 0) {
    return "Lagstraff " + lag + ": " + (event.minutes ?? 2) + " minuter för " + brott + ". Tid " + (event.timeStr ?? "") + " i " + PERIOD_NAME[event.period ?? "P1"] + ".";
  }
  return (
    "Utvisning " +
    lag +
    ": nr " +
    (event.playerNo ?? "?") +
    ", " +
    (event.minutes ?? 2) +
    " minuter för " +
    brott +
    ". Tid " +
    (event.timeStr ?? "") +
    " i " +
    PERIOD_NAME[event.period ?? "P1"] +
    "."
  );
}

/**
 * Härleder speakertexter ur den ordnade loggen. Texterna loggas inte.
 * Samma logg ger samma kö på alla enheter.
 */
export function deriveAnnouncements(
  log: readonly PilotEvent[],
  rules: SeriesRules,
  meta: { homeName: string; awayName: string; clockInput: "simulated" | "manual" } = {
    homeName: "Hemmalaget",
    awayName: "Bortalaget",
    clockInput: "simulated",
  }
): AnnouncementQueue {
  const hockey = hockeyRulesFromState({ otSkaters: rules.otSkaters, hockeyRules: rules });
  const effective = applyAmendVoid(log);
  const chronological = log.slice().sort((a, b) => (a.hubSeq ?? 0) - (b.hubSeq ?? 0) || a.id.localeCompare(b.id));
  const acked = new Set<string>();
  for (const event of chronological) {
    if ((event.type === "speaker_ack" || event.type === "speaker_skip") && event.announcementKey) {
      acked.add(event.announcementKey);
    }
  }

  const items: DerivedAnnouncement[] = [];
  const seen = new Set<string>();
  const push = (item: Omit<DerivedAnnouncement, "acked">) => {
    if (seen.has(item.announcementKey)) return;
    seen.add(item.announcementKey);
    items.push({ ...item, acked: acked.has(item.announcementKey) });
  };

  let period: PeriodKey = "P1";
  let remaining = rules.periodLenSec;
  let modeShootout = false;
  let penalties: ActivePenalty[] = [];
  const liveGoals: PilotEvent[] = [];
  const oneMinuteDone = new Set<PeriodKey>();

  const teamShCount = (team: TeamKey) =>
    penalties.filter((p) => p.team === team && p.countsShorthanded).length;

  const maybeFullStrength = (team: TeamKey, triggerId: string) => {
    if (modeShootout) return;
    if (teamShCount(team) > 0) return;
    const key = "full_strength:" + period + ":" + team + ":" + triggerId;
    push({
      announcementKey: key,
      text: names(meta, team) + " fulltaligt.",
      priority: 1,
      sourceEventId: triggerId,
    });
  };

  for (const event of effective) {
    if (event.type === "speaker_ack" || event.type === "speaker_skip") continue;
    if (event.type === "amend" || event.type === "void") {
      const target = chronological.find((item) => item.id === event.correctsEventId);
      if (target?.type === "goal") {
        const relatedAcked =
          acked.has("event:" + target.id) ||
          acked.has("pp_goal:" + target.id) ||
          [...acked].some((key) => key.endsWith(":" + target.id));
        if (relatedAcked || items.some((item) => item.sourceEventId === target.id && item.acked)) {
          push({
            announcementKey: "correction:" + event.id,
            text:
              event.type === "void"
                ? "RÄTTELSE: målet för " + names(meta, target.team ?? "home") + " " + (target.timeStr ?? "") + " i " + PERIOD_NAME[target.period ?? period] + " är struket."
                : "RÄTTELSE: målet " + (target.timeStr ?? "") + " i " + PERIOD_NAME[target.period ?? period] + " för " + names(meta, target.team ?? "home") + " är rättat.",
            priority: 2,
            sourceEventId: event.id,
          });
        }
      }
      continue;
    }

    if (event.type === "shootout_start") {
      modeShootout = true;
      continue;
    }
    if (event.type === "shootout_attempt" && event.team && event.result) {
      push({
        announcementKey: "event:" + event.id,
        text:
          "Straffläggning " +
          names(meta, event.team) +
          ": nr " +
          (event.playerNo ?? "?") +
          " " +
          (event.result === "goal" ? "mål" : event.result === "saved" ? "räddning" : "utanför") +
          ".",
        priority: 3,
        sourceEventId: event.id,
      });
      continue;
    }

    if (event.type === "period_advance") {
      period = event.nextPeriod ?? period;
      remaining = periodLengthFor(period, rules);
      continue;
    }

    if (event.period) period = event.period;

    if (event.type === "clock") {
      const prev = remaining;
      remaining = remainingFromEvent(event, remaining);
      if (event.clockKind === "tick" || event.clockKind === "adjust" || event.clockKind === "stop") {
        const delta = Math.max(0, prev - remaining);
        if (delta > 0 && penalties.length > 0) {
          const beforeHome = teamShCount("home");
          const beforeAway = teamShCount("away");
          const serving = penalties.filter((p) => p.serving !== false && p.countsShorthanded);
          penalties = penalties
            .map((p) => (p.serving === false ? p : { ...p, remainingSec: p.remainingSec - delta }))
            .filter((p) => p.remainingSec > 0 || !p.countsShorthanded);
          for (const team of ["home", "away"] as TeamKey[]) {
            const lastExpired = serving
              .filter((p) => p.team === team)
              .sort((a, b) => a.remainingSec - b.remainingSec)[0];
            if (teamShCount(team) === 0 && (team === "home" ? beforeHome : beforeAway) > 0 && lastExpired) {
              if (meta.clockInput !== "manual") {
                maybeFullStrength(team, lastExpired.eventId);
              }
            }
          }
        }
        if (meta.clockInput !== "manual" && !modeShootout && prev > 60 && remaining <= 60 && !oneMinuteDone.has(period)) {
          oneMinuteDone.add(period);
          const score = scoreOf(liveGoals);
          push({
            announcementKey: "one_minute_left:" + period,
            text: oneMinuteText(period, score, rules),
            priority: 1,
          });
        }
      }
      continue;
    }

    if (event.type === "penalty" && event.team) {
      const minutes = event.minutes ?? 2;
      const sh = event.offsetting === true ? false : countsShorthanded(minutes);
      penalties = enqueuePenalty(
        penalties,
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
      push({
        announcementKey: "event:" + event.id,
        text: penaltyText(event, meta),
        priority: 3,
        sourceEventId: event.id,
      });
      continue;
    }

    if (event.type === "goal" && event.team) {
      const before = onIceStrength(period, penalties, hockey);
      const pp = event.team === "home" ? before.home > before.away : before.away > before.home;
      const conceding = otherTeam(event.team);
      const beforeSh = teamShCount(conceding);
      penalties = applyPowerPlayGoal(penalties, event.team, period, hockey);
      liveGoals.push(event);
      const score = scoreOf(liveGoals);
      push({
        announcementKey: "event:" + event.id,
        text: goalText(event, score, meta),
        priority: 3,
        sourceEventId: event.id,
      });
      if (!modeShootout && pp) {
        push({
          announcementKey: "pp_goal:" + event.id,
          text: "Mål i powerplay för " + names(meta, event.team) + ".",
          priority: 1,
          sourceEventId: event.id,
        });
      }
      if (!modeShootout && period !== "OT" && beforeSh > 0 && teamShCount(conceding) === 0) {
        maybeFullStrength(conceding, event.id);
      }
      continue;
    }

    if (event.type === "timeout" || event.type === "goalie" || event.type === "match_end" || event.type === "match_ready") {
      if (event.type === "match_ready") continue;
      push({
        announcementKey: "event:" + event.id,
        text:
          event.type === "timeout"
            ? "Timeout " + names(meta, event.team ?? "home") + "."
            : event.type === "goalie"
              ? "Målvaktsbyte " + names(meta, event.team ?? "home") + ": nr " + (event.playerNo ?? "?") + "."
              : "Matchen är slut. Ställningen är " + scoreOf(liveGoals).home + "-" + scoreOf(liveGoals).away + ".",
        priority: 3,
        sourceEventId: event.id,
      });
      continue;
    }

    if (event.type === "announcement_trigger") {
      const kind = event.kind ?? "one_minute_left";
      let text = "Nu återstår 1 minut av perioden.";
      if (kind === "full_strength") text = names(meta, event.team ?? "home") + " fulltaligt.";
      if (kind === "pp_goal") text = "Mål i powerplay för " + names(meta, event.team ?? "home") + ".";
      if (kind === "one_minute_left") text = oneMinuteText(period, scoreOf(liveGoals), rules);
      push({
        announcementKey: "manual:" + event.id,
        text,
        priority: 1,
        sourceEventId: event.id,
      });
    }
  }

  const unread = items.filter((item) => !item.acked);
  unread.sort((a, b) => a.priority - b.priority);
  return { items, unread };
}

export function serializeQueue(queue: AnnouncementQueue): string {
  return JSON.stringify({
    items: queue.items.map((item) => ({
      announcementKey: item.announcementKey,
      text: item.text,
      priority: item.priority,
      acked: item.acked,
    })),
    unread: queue.unread.map((item) => item.announcementKey),
  });
}
