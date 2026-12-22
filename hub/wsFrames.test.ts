import { describe, expect, it } from "vitest";
import { decodeFrames, encodeText, MAX_WS_FRAME_BYTES } from "./realtime.ts";

describe("WebSocket-ramar", () => {
  it("P12-1 kodar text längre än 65 535 byte med 64-bitars längd", () => {
    const text = "a".repeat(70_000);
    const frame = encodeText(text);
    expect(frame[1]).toBe(127);
    expect(Number(frame.readBigUInt64BE(2))).toBe(70_000);
    const decoded = decodeFrames(frame);
    expect(decoded.messages[0]).toBe(text);
    expect(decoded.tooBig).toBe(false);
  });

  it("P12-1 avvisar en ram över maxstorleken", () => {
    const header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(MAX_WS_FRAME_BYTES + 1), 2);
    const decoded = decodeFrames(header);
    expect(decoded.tooBig).toBe(true);
  });

  it("P12-3 läser Ping så att servern kan svara med Pong", () => {
    const payload = Buffer.from("hb");
    const frame = Buffer.concat([Buffer.from([0x89, payload.length]), payload]);
    const decoded = decodeFrames(frame);
    expect(decoded.pings).toHaveLength(1);
    expect(decoded.pings[0]?.toString("utf8")).toBe("hb");
  });
});
