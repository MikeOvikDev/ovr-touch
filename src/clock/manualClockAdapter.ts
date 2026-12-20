import { defaultMonotonicMs, remainingFromAnchor, type ClockAnchor, createAnchor } from "./monotonicClock";
import type { ClockSignal, ClockSnapshot, ClockSourceAdapter } from "./clockSource";

/**
 * Manuell klocka när hallens signal saknas.
 * Tidtagaren startar och stoppar lokalt. Inga nätverksanrop.
 */
export class ManualClockAdapter implements ClockSourceAdapter {
  readonly sourceId = "manual";
  readonly kind = "manual" as const;

  private anchor: ClockAnchor;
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
      signalPresent: false,
      monotonicMs,
    };
  }

  operatorStart(): void {
    const monotonicMs = this.now();
    const remainingSec = remainingFromAnchor(this.anchor, monotonicMs);
    this.anchor = createAnchor(remainingSec, monotonicMs, true);
    this.emit({ type: "running", remainingSec, monotonicMs });
  }

  operatorStop(): void {
    const monotonicMs = this.now();
    const remainingSec = remainingFromAnchor(this.anchor, monotonicMs);
    this.anchor = createAnchor(remainingSec, monotonicMs, false);
    this.emit({ type: "stopped", remainingSec, monotonicMs });
  }

  operatorSetRemaining(remainingSec: number): void {
    const monotonicMs = this.now();
    this.anchor = createAnchor(remainingSec, monotonicMs, this.anchor.running);
    this.emit({
      type: "sync",
      remainingSec: remainingFromAnchor(this.anchor, monotonicMs),
      running: this.anchor.running,
      monotonicMs,
    });
  }

  private emit(signal: ClockSignal): void {
    for (const listener of this.listeners) listener(signal);
  }
}
