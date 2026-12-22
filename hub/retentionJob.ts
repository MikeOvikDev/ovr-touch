import { hubMustPurge, matchStartMs } from "../src/domain/retention.ts";
import type { HubStore } from "./store.ts";

export function runHubRetention(store: HubStore, nowMs: number): string[] {
  const purged: string[] = [];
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
    const submitted = store.db.prepare("SELECT signed_submitted_at FROM matches WHERE match_id = ?").get(matchId) as {
      signed_submitted_at: string | null;
    };
    if (
      hubMustPurge({
        nowMs,
        matchStartMs: start,
        signedAndSubmittedAtMs: submitted.signed_submitted_at ? Date.parse(submitted.signed_submitted_at) : null,
      })
    ) {
      store.purgeMatch(matchId);
      purged.push(matchId);
    }
  }
  store.db.prepare("DELETE FROM security_log WHERE at < ?").run(new Date(nowMs - 90 * 24 * 60 * 60 * 1000).toISOString());
  return purged;
}
