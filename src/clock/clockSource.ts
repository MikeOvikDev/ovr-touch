/**
 * Klockkälla som bara tar emot signaler.
 * Adaptern skickar aldrig kommandon till hallens tavla eller någon extern enhet.
 */

export type ClockSourceKind = "manual" | "simulated";

export type ClockMark = "manuell" | "simulerad";

export type ClockSignal =
  | { type: "running"; remainingSec: number; monotonicMs: number }
  | { type: "stopped"; remainingSec: number; monotonicMs: number }
  | { type: "sync"; remainingSec: number; running: boolean; monotonicMs: number }
  | { type: "signal_lost"; monotonicMs: number }
  | { type: "signal_restored"; monotonicMs: number };

export interface ClockSnapshot {
  remainingSec: number;
  running: boolean;
  signalPresent: boolean;
  monotonicMs: number;
}

export interface ClockSourceAdapter {
  readonly sourceId: string;
  readonly kind: ClockSourceKind;
  subscribe(listener: (signal: ClockSignal) => void): () => void;
  getSnapshot(): ClockSnapshot;
}

export function clockMarkForKind(kind: ClockSourceKind, signalPresent: boolean): ClockMark {
  if (kind === "manual" || !signalPresent) return "manuell";
  return "simulerad";
}

export const MANUAL_CLOCK_BANNER = "Klocksignal saknas – manuell tid";
