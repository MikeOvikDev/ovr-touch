import { projectMatch } from "../src/domain/projection.ts";
import { seriesRulesFor } from "../src/domain/seriesRules.ts";
import type { HubStore } from "./store.ts";

export interface HubClockState {
  mode: string;
  period: string;
  remainingSec: number;
  clockRunning: boolean;
  score: { home: number; away: number };
  lastHubSeq: number;
  homeName: string;
  awayName: string;
  clockInput: "simulated" | "manual";
}

function lastClockRecordedAt(events: { type: string; recordedAt: string }[]): number | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const event = events[i];
    if (event?.type === "clock") {
      const parsed = Date.parse(event.recordedAt);
      return Number.isFinite(parsed) ? parsed : null;
    }
  }
  return null;
}

/** Klockan som klienterna visar. Hubbens logg är källan, med löpande avdrag medan klockan går. */
export function hubClockState(store: HubStore, matchId: string, nowMs: number): HubClockState {
  const meta = store.readMeta(matchId);
  const events = store.readEvents(matchId);
  const projection = projectMatch(events, seriesRulesFor(meta.rulesVersion), meta);
  let remainingSec = projection.remainingSec;
  if (projection.clockRunning) {
    const anchor = lastClockRecordedAt(events);
    if (anchor !== null) {
      const elapsed = Math.max(0, Math.floor((nowMs - anchor) / 1000));
      remainingSec = Math.max(0, projection.remainingSec - elapsed);
    }
  }
  return {
    mode: projection.mode,
    period: projection.period,
    remainingSec,
    clockRunning: projection.clockRunning,
    score: projection.score,
    lastHubSeq: events.at(-1)?.hubSeq ?? 0,
    homeName: meta.homeName,
    awayName: meta.awayName,
    clockInput: meta.clockInput,
  };
}
