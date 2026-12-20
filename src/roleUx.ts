import {
  defendingTeam,
  sideForRole,
  type ActivePenalty,
  type MatchEvent,
  type PeriodKey,
  type RoleKey,
  type SideKey,
  type TeamKey,
} from "./matchLogic";

/** Varning i båset när en utvisning har så här många sekunder kvar. */
export const PENALTY_WARN_SEC = 10;

/**
 * Bara tidtagaren och OVR får starta och stoppa matchklockan.
 * Övriga roller ser tiden men kan inte styra den.
 */
export function canControlClock(role: RoleKey | null | undefined): boolean {
  return role === "tidtagare" || role === "ovr";
}

/**
 * Laget som båsansvarig tar emot i sitt bås den här perioden.
 * Det är laget som försvarar målet på båsets sida, och det byts när lagen byter sida.
 */
export function boxTeamForRole(
  role: RoleKey | null | undefined,
  period: PeriodKey,
  homeDefendsP1: SideKey,
  numPeriods: 2 | 3,
  otHomeDefends?: SideKey | null
): TeamKey | null {
  if (!role) return null;
  const side = sideForRole(role);
  if (!side) return null;
  return defendingTeam(side, period, homeDefendsP1, numPeriods, otHomeDefends);
}

/** Pågående utvisningar för båsets eget lag. Andra lagets utvisningar döljs. */
export function penaltiesForBox(
  penalties: ActivePenalty[],
  role: RoleKey | null | undefined,
  period: PeriodKey,
  homeDefendsP1: SideKey,
  numPeriods: 2 | 3,
  otHomeDefends?: SideKey | null
): ActivePenalty[] {
  const team = boxTeamForRole(role, period, homeDefendsP1, numPeriods, otHomeDefends);
  if (!team) return [];
  return penalties.filter((penalty) => penalty.team === team);
}

/** Sant när utvisningen fortfarande pågår och har högst 10 sekunder kvar. */
export function isPenaltyExpiringSoon(remainingSec: number, warnAt: number = PENALTY_WARN_SEC): boolean {
  return remainingSec > 0 && remainingSec <= warnAt;
}

export function speakerAckedIdsOf(ids: string[] | undefined): string[] {
  return ids ?? [];
}

export function isSpeakerAcked(eventId: string, ackedIds: string[] | undefined): boolean {
  return speakerAckedIdsOf(ackedIds).includes(eventId);
}

/**
 * Speakern läser i tidsordning. `events` kommer med nyast först, så kön vänds.
 * Skott och klockjusteringar ingår inte i underlaget.
 */
export function unreadSpeakerEvents(events: MatchEvent[], ackedIds: string[] | undefined): MatchEvent[] {
  const acked = new Set(speakerAckedIdsOf(ackedIds));
  return events
    .filter((event) => event.type !== "shot" && event.type !== "clock" && !acked.has(event.id))
    .slice()
    .reverse();
}
