import { hubMustPurge, hubMustWarnUnsubmitted, matchStartMs } from "../src/domain/retention.ts";
import type { HubStore } from "./store.ts";

export interface RetentionResult {
  purged: string[];
  warnings: string[];
}

export function runHubRetention(store: HubStore, nowMs: number): RetentionResult {
  const purged: string[] = [];
  const warnings: string[] = [];
  for (const matchId of store.listMatchIds()) {
    const meta = store.readMeta(matchId);
    const events = store.readEvents(matchId);
    const firstStart = events.find((event) => event.type === "clock" && event.clockKind === "start");
    const ready = events.find((event) => event.type === "match_ready");
    const start = matchStartMs({
      createdAt: meta.createdAt,
      matchReadyAt: ready?.recordedAt ?? null,
      firstClockStartAt: firstStart?.recordedAt ?? null,
    });
    const submitted = store.submittedAt(matchId);
    const input = {
      nowMs,
      matchStartMs: start,
      signedAndSubmittedAtMs: submitted ? Date.parse(submitted) : null,
    };
    if (hubMustWarnUnsubmitted(input)) warnings.push(matchId);
    if (hubMustPurge(input)) {
      store.purgeMatch(matchId);
      purged.push(matchId);
    }
  }
  store.securityDb
    .prepare("DELETE FROM security_log WHERE at < ?")
    .run(new Date(nowMs - 90 * 24 * 60 * 60 * 1000).toISOString());
  return { purged, warnings };
}
