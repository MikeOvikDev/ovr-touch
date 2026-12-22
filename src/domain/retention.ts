/**
 * Gallringstider enligt B10, A3, F1 och F2.
 * Matchstart = första clock:start, annars match_ready, annars createdAt.
 * Klienten räknar 7 dagar från den tidigaste av egen tid och hubbens tid.
 */

export const MS_HOUR = 60 * 60 * 1000;
export const MS_DAY = 24 * MS_HOUR;

export const HUB_PURGE_AFTER_SUBMIT_MS = 24 * MS_HOUR;
export const HUB_PURGE_LATEST_AFTER_SUBMIT_MS = 72 * MS_HOUR;
export const HUB_UNSUBMITTED_MS = 14 * MS_DAY;
export const HUB_WARN_BEFORE_UNSUBMITTED_MS = 48 * MS_HOUR;
export const CLIENT_HARD_LIMIT_MS = 7 * MS_DAY;
export const CLIENT_AFTER_SUBMIT_MS = 72 * MS_HOUR;
export const SECURITY_LOG_MS = 90 * MS_DAY;

export interface MatchStartAnchors {
  firstClockStartAt?: string | null;
  matchReadyAt?: string | null;
  createdAt: string;
}

export function matchStartIso(anchors: MatchStartAnchors): string {
  if (anchors.firstClockStartAt) return anchors.firstClockStartAt;
  if (anchors.matchReadyAt) return anchors.matchReadyAt;
  return anchors.createdAt;
}

export function matchStartMs(anchors: MatchStartAnchors): number {
  return Date.parse(matchStartIso(anchors));
}

/** F1: tidigaste av klientens och hubbens matchstart. Fristen förlängs aldrig. */
export function clientMatchStartMs(clientStartMs: number, hubStartMs: number | null): number {
  if (hubStartMs === null) return clientStartMs;
  return Math.min(clientStartMs, hubStartMs);
}

export interface ClientRetentionInput {
  nowMs: number;
  clientMatchStartMs: number;
  hubMatchStartMs: number | null;
  signedAndSubmittedAtMs: number | null;
  signedPurgeSignal: boolean;
}

export function clientMustPurge(input: ClientRetentionInput): boolean {
  if (input.signedPurgeSignal) return true;
  const start = clientMatchStartMs(input.clientMatchStartMs, input.hubMatchStartMs);
  if (input.nowMs >= start + CLIENT_HARD_LIMIT_MS) return true;
  if (input.signedAndSubmittedAtMs !== null && input.nowMs >= input.signedAndSubmittedAtMs + CLIENT_AFTER_SUBMIT_MS) {
    return true;
  }
  return false;
}

export interface HubRetentionInput {
  nowMs: number;
  matchStartMs: number;
  signedAndSubmittedAtMs: number | null;
}

export function hubMustPurge(input: HubRetentionInput): boolean {
  if (input.signedAndSubmittedAtMs !== null) {
    return input.nowMs >= input.signedAndSubmittedAtMs + HUB_PURGE_AFTER_SUBMIT_MS;
  }
  return input.nowMs >= input.matchStartMs + HUB_UNSUBMITTED_MS;
}

export function hubMustWarnUnsubmitted(input: HubRetentionInput): boolean {
  if (input.signedAndSubmittedAtMs !== null) return false;
  const deadline = input.matchStartMs + HUB_UNSUBMITTED_MS;
  return input.nowMs >= deadline - HUB_WARN_BEFORE_UNSUBMITTED_MS && input.nowMs < deadline;
}

export function hubLatestPurgeDue(input: HubRetentionInput): boolean {
  if (input.signedAndSubmittedAtMs === null) return hubMustPurge(input);
  return input.nowMs >= input.signedAndSubmittedAtMs + HUB_PURGE_LATEST_AFTER_SUBMIT_MS;
}
