import { defaultMonotonicMs, remainingFromAnchor, type ClockAnchor, createAnchor } from "./monotonicClock";
import type { ClockSignal, ClockSnapshot, ClockSourceAdapter } from "./clockSource";

/**
 * Lokal simulator av hallens tavla.
 * Den tar bara emot låtsassignaler i processen. Ingen RS485, inget nät.
 */
export class SimulatedClockAdapter implements ClockSourceAdapter {
  readonly sourceId = "simulated";
  readonly kind = "simulated" as const;

  private anchor: ClockAnchor;
  private signalPresent = true;
  private readonly listeners = new Set<(signal: ClockSignal) => void>();
  private readonly now: () => number;

  constructor(remainingSec: number, now: () => number = defaultMonotonicMs) {
    this.now = now;
    this.anchor = createAnchor(remainingSec, now(), false);
  }

  subscribe(listener: (signal: ClockSignal) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getSnapshot(): ClockSnapshot {
    const monotonicMs = this.now();
    return {
      remainingSec: remainingFromAnchor(this.anchor, monotonicMs),
      running: this.anchor.running,
      signalPresent: this.signalPresent,
      monotonicMs,
    };
  }

  /** Demo: låtsas att tavlan startade. Skickar inget till hårdvara. */
  simulateBoardStart(): void {
    if (!this.signalPresent) return;
    const monotonicMs = this.now();
    const remainingSec = remainingFromAnchor(this.anchor, monotonicMs);
    this.anchor = createAnchor(remainingSec, monotonicMs, true);
    this.emit({ type: "running", remainingSec, monotonicMs });
  }

  simulateBoardStop(): void {
    if (!this.signalPresent) return;
    const monotonicMs = this.now();
    const remainingSec = remainingFromAnchor(this.anchor, monotonicMs);
    this.anchor = createAnchor(remainingSec, monotonicMs, false);
    this.emit({ type: "stopped", remainingSec, monotonicMs });
  }

  simulateBoardSetRemaining(remainingSec: number): void {
    if (!this.signalPresent) return;
    const monotonicMs = this.now();
    this.anchor = createAnchor(remainingSec, monotonicMs, this.anchor.running);
    this.emit({
      type: "sync",
      remainingSec: remainingFromAnchor(this.anchor, monotonicMs),
      running: this.anchor.running,
      monotonicMs,
    });
  }

  simulateSignalLost(): void {
    if (!this.signalPresent) return;
    const monotonicMs = this.now();
    const remainingSec = remainingFromAnchor(this.anchor, monotonicMs);
    this.anchor = createAnchor(remainingSec, monotonicMs, this.anchor.running);
    this.signalPresent = false;
    this.emit({ type: "signal_lost", monotonicMs });
  }

  simulateSignalRestored(): void {
    if (this.signalPresent) return;
    this.signalPresent = true;
    this.emit({ type: "signal_restored", monotonicMs: this.now() });
  }

  private emit(signal: ClockSignal): void {
    for (const listener of this.listeners) listener(signal);
  }
}
