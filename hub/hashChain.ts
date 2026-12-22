import { createHash } from "node:crypto";
import { canonicalJson } from "./canonical.ts";

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export function genesisHash(matchId: string): string {
  return sha256Hex(matchId);
}

export function eventHash(prevHash: string, eventWithoutHash: unknown): string {
  return sha256Hex(prevHash + canonicalJson(eventWithoutHash));
}

export function verifyChain(
  matchId: string,
  events: Array<{ prev_hash?: string; hash?: string } & object>
): boolean {
  let prev = genesisHash(matchId);
  for (const event of events) {
    if (event.prev_hash !== prev) return false;
    const expected = eventHash(prev, event);
    if (event.hash !== expected) return false;
    prev = expected;
  }
  return true;
}
