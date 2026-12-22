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

function deepEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (typeof left !== typeof right) return false;
  if (left === null || right === null) return false;
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    return left.every((item, index) => deepEqual(item, right[index]));
  }
  if (typeof left !== "object" || typeof right !== "object") return false;
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const leftKeys = Object.keys(leftRecord).sort();
  const rightKeys = Object.keys(rightRecord).sort();
  if (leftKeys.length !== rightKeys.length) return false;
  return leftKeys.every((key, index) => key === rightKeys[index] && deepEqual(leftRecord[key], rightRecord[key]));
}

/** Jämför hela det normaliserade matchläget efter återläsning. */
export function migratedStateMatches(expected: DemoState, raw: unknown): boolean {
  const parsed = validateStoredState(raw);
  if (!parsed.ok) return false;
  const expectedNorm = validateStoredState(expected);
  if (!expectedNorm.ok) return false;
  return deepEqual(parsed.state, expectedNorm.state);
}
