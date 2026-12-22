import type { MatchEvent } from "../matchLogic";
import type { PilotEvent } from "../domain/events";
import { isOffenceCode, type OffenceCode } from "../domain/codes";

const OFFENCE_FROM_LEGACY: Record<string, OffenceCode> = {
  Hakning: "HOOKING",
  Slashing: "SLASHING",
  Tripping: "TRIPPING",
  Roughing: "ROUGHING",
  Interference: "INTERFERENCE",
  "Too many men": "TOO_MANY_MEN",
  Boarding: "BOARDING",
  "High sticking": "HIGH_STICKING",
};

export function matchEventsToPilotLog(events: readonly MatchEvent[], matchId = "demo-001"): PilotEvent[] {
  return events
    .slice()
    .reverse()
    .map((event, index) => {
      const offenceCode = event.offence
        ? isOffenceCode(event.offence)
          ? event.offence
          : OFFENCE_FROM_LEGACY[event.offence]
        : undefined;
      const pilot: PilotEvent = {
        id: event.id,
        matchId,
        schemaversion: 3,
        hubSeq: index + 1,
        deviceId: "local",
        deviceSeq: index + 1,
        actorRole: event.actorRole && event.actorRole !== undefined ? (event.actorRole as PilotEvent["actorRole"]) : "ovr",
        actorPseudonym: "p-local",
        recordedAt: event.recordedAt ?? "2026-12-22T18:00:00.000Z",
        type: event.type,
        team: event.team,
        period: event.period,
        timeStr: event.timeStr,
        playerNo: event.playerNo,
        assist1: event.assist1,
        assist2: event.assist2,
        gs: event.gs,
        eng: event.eng,
        minutes: event.minutes,
        offenceCode,
        remainingSec: event.toSec,
        toSec: event.toSec,
        fromSec: event.fromSec,
        clockKind: event.clockKind,
        clockSource: event.clockSource,
        correctsEventId: event.correctsEventId,
        reason: event.reason,
      };
      return pilot;
    });
}
