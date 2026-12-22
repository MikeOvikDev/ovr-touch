import { beforeEach, describe, expect, it } from "vitest";
import type { MatchEvent } from "./matchLogic";
import {
  applyProtocolSeal,
  canPurgeOutbox,
  clearOutboxForNewMatch,
  enqueueEvent,
  flushOutbox,
  listOutbox,
  markAcked,
  purgeOutboxIfAllowed,
  reconcileOutboxWithEvents,
} from "./outbox";
import { resetOvrDb } from "./idb";
import { MockSyncTransport } from "./syncTransport";
import { uuidv7 } from "./uuidv7";

function goalEvent(id: string, synced = false): MatchEvent {
  return {
    id,
    type: "goal",
    team: "home",
    period: "P1",
    timeStr: "01:00",
    playerNo: 11,
    assist1: null,
    assist2: null,
    gs: "EQ",
    eng: false,
    plusLine: 1,
    minusLine: 1,
    side: "bortre",
    synced,
  };
}

describe("outbox", () => {
  beforeEach(async () => {
    await resetOvrDb();
    await clearOutboxForNewMatch();
  });

  it("lägger händelser i kön med UUIDv7 som id", async () => {
    const id = uuidv7();
    await enqueueEvent(goalEvent(id));
    const rows = await listOutbox();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.id).toBe(id);
    expect(rows[0]?.status).toBe("pending");
  });

  it("behåller samma post om samma händelse-id köas igen", async () => {
    const id = uuidv7();
    await enqueueEvent(goalEvent(id), 10);
    await enqueueEvent(goalEvent(id), 20);
    expect(await listOutbox()).toHaveLength(1);
  });

  it("ACK markerar händelsen som synkad men lämnar den i kön", async () => {
    const id = uuidv7();
    await enqueueEvent(goalEvent(id));
    await markAcked([id]);
    const rows = await listOutbox();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.status).toBe("synced");
    expect(rows[0]?.event.synced).toBe(true);
    expect(rows[0]?.ackedAt).toBeTypeOf("number");
  });

  it("flush via MockSyncTransport ACK:ar utan att tömma kön", async () => {
    const transport = new MockSyncTransport();
    const id = uuidv7();
    await enqueueEvent(goalEvent(id));
    const after = await flushOutbox(transport);
    expect(transport.sent).toHaveLength(1);
    expect(after).toHaveLength(1);
    expect(after[0]?.status).toBe("synced");
  });

  it("skickar inte samma väntande poster två gånger vid samtidiga flush", async () => {
    const transport = new MockSyncTransport();
    transport.delayMs = 40;
    const id = uuidv7();
    await enqueueEvent(goalEvent(id));
    const [first, second] = await Promise.all([flushOutbox(transport), flushOutbox(transport)]);
    expect(transport.sent).toHaveLength(1);
    expect(first[0]?.status).toBe("synced");
    expect(second[0]?.status).toBe("synced");
  });

  it("lämnar händelsen väntande om mocken är offline", async () => {
    const transport = new MockSyncTransport();
    transport.offline = true;
    const id = uuidv7();
    await enqueueEvent(goalEvent(id));
    await expect(flushOutbox(transport)).rejects.toThrow(/offline/);
    const rows = await listOutbox();
    expect(rows[0]?.status).toBe("pending");
  });
});

describe("gallring D1", () => {
  beforeEach(async () => {
    await resetOvrDb();
    await clearOutboxForNewMatch();
  });

  it("tömmer inte kön vid ACK", async () => {
    const id = uuidv7();
    await enqueueEvent(goalEvent(id));
    await markAcked([id]);
    expect(await purgeOutboxIfAllowed({ signed: false, confirmed: false })).toBe(false);
    expect(await listOutbox()).toHaveLength(1);
  });

  it("tömmer inte kön när protokollet bara är signerat", async () => {
    await enqueueEvent(goalEvent(uuidv7()));
    expect(canPurgeOutbox({ signed: true, confirmed: false })).toBe(false);
    expect(await applyProtocolSeal({ signed: true, confirmed: false })).toBe(false);
    expect(await listOutbox()).toHaveLength(1);
  });

  it("tömmer inte kön när protokollet bara är bekräftat", async () => {
    await enqueueEvent(goalEvent(uuidv7()));
    expect(await applyProtocolSeal({ signed: false, confirmed: true })).toBe(false);
    expect(await listOutbox()).toHaveLength(1);
  });

  it("tömmer kön först när protokollet är signerat och bekräftat", async () => {
    const id = uuidv7();
    await enqueueEvent(goalEvent(id));
    await markAcked([id]);
    expect(await applyProtocolSeal({ signed: true, confirmed: true })).toBe(true);
    expect(await listOutbox()).toHaveLength(0);
  });

  it("lägger inte tillbaka händelser efter D1-gallring", async () => {
    const event = goalEvent(uuidv7(), true);
    await enqueueEvent(event);
    await applyProtocolSeal({ signed: true, confirmed: true });
    await reconcileOutboxWithEvents([event], { signed: true, confirmed: true });
    expect(await listOutbox()).toHaveLength(0);
  });
});
