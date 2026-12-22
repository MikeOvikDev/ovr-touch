import type { ActivePenalty, MatchEvent, RoleKey, TeamKey } from "./matchLogic";

/** Varning i båset när en utvisning har så här många sekunder kvar. */
export const PENALTY_WARN_SEC = 10;

/**
 * Bara tidtagaren och OVR får starta och stoppa matchklockan.
 * Övriga roller ser tiden men kan inte styra den.
 */
export function canControlClock(role: RoleKey | null | undefined): boolean {
  return role === "tidtagare" || role === "ovr";
}

export function isBoxRole(role: RoleKey | null | undefined): boolean {
  return role === "boxSekretariat" || role === "boxBortre";
}

/**
 * Pågående utvisningar för det lag som valdes när båsrollen togs.
 * Laget följer inte med när lagen byter ände mellan perioderna.
 */
export function penaltiesForBox(penalties: ActivePenalty[], team: TeamKey | null | undefined): ActivePenalty[] {
  if (team !== "home" && team !== "away") return [];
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
