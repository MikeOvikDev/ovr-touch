import type { ClockMark } from "./clockSource";
import type { MatchEvent, PeriodKey } from "../matchLogic";

export type ClockEventKind = "start" | "stop" | "tick" | "adjust" | "signal_lost" | "signal_restored" | "correct";

export function shouldLogSparseTick(
  lastLoggedElapsedSec: number | null,
  elapsedSec: number,
  intervalSec: number
): boolean {
  if (intervalSec <= 0) return false;
  if (lastLoggedElapsedSec === null) return elapsedSec >= intervalSec;
  return elapsedSec - lastLoggedElapsedSec >= intervalSec;
}

export function makeClockEvent(input: {
  id: string;
  period: PeriodKey;
  timeStr: string;
  kind: ClockEventKind;
  remainingSec: number;
  clockMark: ClockMark;
  fromSec?: number;
  toSec?: number;
  penSnapshot?: MatchEvent["penSnapshot"];
  synced: boolean;
  correctsEventId?: string;
  actorRole?: MatchEvent["actorRole"];
  recordedAt?: string;
  reason?: MatchEvent["reason"];
}): MatchEvent {
  const notes: Record<ClockEventKind, string> = {
    start: "Klocka startad",
    stop: "Klocka stoppad",
    tick: "Klocktick",
    adjust: "Klocka justerad",
    signal_lost: "Klocksignal saknas – manuell tid",
    signal_restored: "Klocksignal åter",
    correct: "Korrigering av klockhändelse",
  };
  return {
    id: input.id,
    type: "clock",
    team: "home",
    period: input.period,
    timeStr: input.timeStr,
    clockKind: input.kind,
    clockSource: input.clockMark,
    note: input.reason === "recovery" ? "Klocka stoppad efter omladdning" : notes[input.kind],
    fromSec: input.fromSec ?? input.remainingSec,
    toSec: input.toSec ?? input.remainingSec,
    penSnapshot: input.penSnapshot,
    correctsEventId: input.correctsEventId,
    actorRole: input.actorRole,
    recordedAt: input.recordedAt,
    reason: input.reason,
    synced: input.synced,
  };
}
