import { beforeEach, describe, expect, it } from "vitest";
import type { PilotEvent } from "../domain/events";
import { purgeClientMatchStores } from "./clientRetention";
import { clearHubOutbox, enqueueHubEvent, markHubEventRejected, pendingHubEvents } from "./hubOutbox";
import { interpolateClock } from "./hubSync";

function event(id: string, matchId: string): PilotEvent {
  return {
    id,
    matchId,
    schemaversion: 3,
    deviceId: "dev-1",
    deviceSeq: 1,
    actorRole: "ovr",
    actorPseudonym: "p-test",
    recordedAt: "2026-12-22T18:00:00.000Z",
    type: "match_ready",
  };
}

describe("hubbens klientutkorg", () => {
  beforeEach(async () => {
    await clearHubOutbox();
  });

  it("P12-2 pendingHubEvents tar bara med den aktuella matchen", async () => {
    await enqueueHubEvent(event("e1", "demo-a"));
    await enqueueHubEvent(event("e2", "demo-b"));
    const pending = await pendingHubEvents("demo-a");
    expect(pending.map((item) => item.id)).toEqual(["e1"]);
  });

  it("P12-2 nack tar bort händelsen från kön som skickas om", async () => {
    await enqueueHubEvent(event("e1", "demo-a"));
    await markHubEventRejected("e1", "ERR_CLOCK_RUNNING_INPUT_LOCKED");
    expect(await pendingHubEvents("demo-a")).toEqual([]);
  });

  it("P12-2 purgeClientMatchStores tömmer hubb-outboxen", async () => {
    await enqueueHubEvent(event("e1", "demo-a"));
    await purgeClientMatchStores();
    expect(await pendingHubEvents("demo-a")).toEqual([]);
  });

  it("R24 interpolerar klockan från hubbens tillstånd", () => {
    const clock = interpolateClock(
      {
        mode: "KLOCKAN_GAR",
        period: "P1",
        remainingSec: 100,
        clockRunning: true,
        score: { home: 0, away: 0 },
        lastHubSeq: 2,
        homeName: "Hemmalaget",
        awayName: "Bortalaget",
        clockInput: "simulated",
      },
      1_000,
      4_000
    );
    expect(clock.remainingSec).toBe(97);
  });
});
