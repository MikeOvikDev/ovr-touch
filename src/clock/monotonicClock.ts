/**
 * Driftkompenserad matchklocka.
 * Återstående tid räknas från en monoton tidsstämpel, inte genom att
 * räkna setInterval-anrop. Missade tick eller bakgrundsflikar tar igen tiden.
 */

export interface ClockAnchor {
  remainingSec: number;
  monotonicMs: number;
  running: boolean;
}

export function readMonotonicMs(now: () => number = defaultMonotonicMs): number {
  return now();
}

export function defaultMonotonicMs(): number {
  if (typeof performance !== "undefined" && typeof performance.now === "function") {
    return performance.now();
  }
  return Date.now();
}

export function createAnchor(remainingSec: number, monotonicMs: number, running: boolean): ClockAnchor {
  return {
    remainingSec: Math.max(0, remainingSec),
    monotonicMs,
    running,
  };
}

/** Återstående periodtid med decimaler, beräknad från ankaret. */
export function remainingFromAnchor(anchor: ClockAnchor, nowMs: number): number {
  if (!anchor.running) return Math.max(0, anchor.remainingSec);
  const elapsedSec = Math.max(0, (nowMs - anchor.monotonicMs) / 1000);
  return Math.max(0, anchor.remainingSec - elapsedSec);
}

/** Hel sekund som protokollet och utvisningarna använder. */
export function wholeRemainingSec(anchor: ClockAnchor, nowMs: number): number {
  return Math.floor(remainingFromAnchor(anchor, nowMs) + 1e-9);
}

export function freezeAnchor(anchor: ClockAnchor, nowMs: number): ClockAnchor {
  return createAnchor(remainingFromAnchor(anchor, nowMs), nowMs, false);
}

export function startAnchor(anchor: ClockAnchor, nowMs: number): ClockAnchor {
  return createAnchor(remainingFromAnchor(anchor, nowMs), nowMs, true);
}

export function setAnchorRemaining(remainingSec: number, nowMs: number, running: boolean): ClockAnchor {
  return createAnchor(remainingSec, nowMs, running);
}
