import { randomBytes } from "node:crypto";
import type { HubStore } from "./store.ts";

/** Pseudonymen är unik bland sessionerna i samma match (P2). */
export function allocatePseudonym(store: HubStore, matchId: string): string {
  const used = new Set<string>();
  for (const session of store.sessions.values()) {
    if (session.matchId === matchId) used.add(session.pseudonym);
  }
  for (let attempt = 0; attempt < 8; attempt++) {
    const candidate = "p-" + randomBytes(8).toString("hex");
    if (!used.has(candidate)) return candidate;
  }
  throw new Error("PSEUDONYM_EXHAUSTED");
}
