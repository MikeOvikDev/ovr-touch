import { upcastState } from "./schema";
import type { DemoState } from "./types";

/**
 * Strikt läsning i lagringslagret. Använder OVR-02:s uppcaster, som inte
 * fyller i saknade kärnfält och inte filtrerar bort trasiga händelser.
 * Ogiltiga poster ska läggas i karantän av anroparen.
 */

export type ValidateResult = { ok: true; state: DemoState } | { ok: false; reason: string };

export function validateStoredState(raw: unknown): ValidateResult {
  const result = upcastState(raw);
  if (!result.ok) return { ok: false, reason: result.reason };
  return { ok: true, state: result.value };
}

/** Jämför verifierad återläsning med det som skulle migreras. */
export function migratedStateMatches(expected: DemoState, raw: unknown): boolean {
  const parsed = validateStoredState(raw);
  if (!parsed.ok) return false;
  const actual = parsed.state;
  if (actual.period !== expected.period || actual.clockSec !== expected.clockSec) return false;
  if (actual.events.length !== expected.events.length) return false;
  for (let i = 0; i < expected.events.length; i++) {
    if (actual.events[i]?.id !== expected.events[i]?.id) return false;
    if (actual.events[i]?.type !== expected.events[i]?.type) return false;
  }
  return actual.homeGoalie === expected.homeGoalie && actual.awayGoalie === expected.awayGoalie;
}
