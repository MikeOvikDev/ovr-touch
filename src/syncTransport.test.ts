import { describe, expect, it } from "vitest";
import type { MatchEvent } from "./matchLogic";
import { MockSyncTransport } from "./syncTransport";
import { uuidv7 } from "./uuidv7";

const event: MatchEvent = {
  id: uuidv7(),
  type: "shot",
  team: "away",
  period: "P1",
  timeStr: "00:20",
  side: "sekretariat",
  synced: false,
};

describe("MockSyncTransport", () => {
  it("ACK:ar skickade händelser utan nätverksanrop", async () => {
    const transport = new MockSyncTransport();
    const acks = await transport.send([event]);
    expect(acks).toEqual([{ eventId: event.id, accepted: true }]);
    expect(transport.sent).toHaveLength(1);
  });

  it("kan neka en enskild händelse", async () => {
    const transport = new MockSyncTransport();
    transport.rejectIds.add(event.id);
    const acks = await transport.send([event]);
    expect(acks[0]?.accepted).toBe(false);
  });

  it("bekräftar signerat protokoll lokalt", async () => {
    const transport = new MockSyncTransport();
    const result = await transport.confirmProtocol({ signedAt: "21:15" });
    expect(result.confirmed).toBe(true);
    expect(transport.confirmCalls).toEqual([{ signedAt: "21:15" }]);
  });
});
