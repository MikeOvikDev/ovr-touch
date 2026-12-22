import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createHubServer } from "./server.ts";
import { HubStore } from "./store.ts";

function maskFrame(opcode: number, payload: Buffer): Buffer {
  const mask = randomBytes(4);
  const masked = Buffer.from(payload);
  for (let i = 0; i < masked.length; i++) masked[i] = (masked[i] ?? 0) ^ (mask[i % 4] ?? 0);
  return Buffer.concat([Buffer.from([0x80 | opcode, 0x80 | payload.length]), mask, masked]);
}

async function withPort(run: (port: number, store: HubStore) => Promise<void>): Promise<void> {
  const store = new HubStore(mkdtempSync(join(tmpdir(), "ovr-wslimit-")));
  const server = createHubServer(store);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  try {
    await run(address.port, store);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

function openSocket(port: number): Promise<import("node:net").Socket> {
  return new Promise((resolve, reject) => {
    const socket = connect(port, "127.0.0.1", () => {
      const key = randomBytes(16).toString("base64");
      socket.write(
        "GET /api/ws HTTP/1.1\r\nHost: hub\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: " +
          key +
          "\r\nSec-WebSocket-Version: 13\r\n\r\n"
      );
      const onData = (chunk: Buffer) => {
        if (chunk.toString("utf8").includes("101")) {
          socket.off("data", onData);
          resolve(socket);
        }
      };
      socket.on("data", onData);
    });
    socket.on("error", reject);
  });
}

describe("WS-gränser", () => {
  it("P12-3 svarar med Pong på Ping", async () => {
    await withPort(async (port) => {
      const socket = await openSocket(port);
      const pong = new Promise<Buffer>((resolve) => {
        socket.on("data", (chunk: Buffer) => resolve(chunk));
      });
      socket.write(maskFrame(0x9, Buffer.from("hb")));
      const frame = await pong;
      expect(frame[0]).toBe(0x8a);
      socket.end();
    });
  });

  it("P12-3 stänger med 1009 när en ram är för stor", async () => {
    await withPort(async (port) => {
      const socket = await openSocket(port);
      const closed = new Promise<Buffer>((resolve) => {
        socket.on("data", (chunk: Buffer) => resolve(chunk));
      });
      const header = Buffer.alloc(14);
      header[0] = 0x81;
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(1024 * 1024 + 1), 2);
      socket.write(header);
      const frame = await closed;
      expect(frame[0]).toBe(0x88);
      expect(frame.readUInt16BE(2)).toBe(1009);
      socket.end();
    });
  });

  it("P12-3 avvisar append med e-post och uppdaterar heartbeat", async () => {
    await withPort(async (port, store) => {
      store.createMatch(
        {
          matchId: "demo-ws",
          dataMode: "demo",
          homeName: "Hemmalaget",
          awayName: "Bortalaget",
          rulesVersion: "SIF-2025-2026-r1",
        },
        "2026-12-22T10:00:00.000Z"
      );
      const token = "tok";
      store.sessions.set(token, {
        matchId: "demo-ws",
        role: "ovr",
        pseudonym: "p-abc",
        deviceId: "dev",
        lastHeartbeatMs: 1,
      });
      const socket = await openSocket(port);
      const messages: string[] = [];
      socket.on("data", (chunk: Buffer) => messages.push(chunk.toString("utf8")));
      const sendJson = (body: unknown) => {
        const payload = Buffer.from(JSON.stringify(body));
        const mask = randomBytes(4);
        const masked = Buffer.from(payload);
        for (let i = 0; i < masked.length; i++) masked[i] = (masked[i] ?? 0) ^ (mask[i % 4] ?? 0);
        const header = Buffer.alloc(4);
        header[0] = 0x81;
        header[1] = 0x80 | 126;
        header.writeUInt16BE(payload.length, 2);
        socket.write(Buffer.concat([header, mask, masked]));
      };
      sendJson({ type: "hello", token, matchId: "demo-ws", afterSeq: 0 });
      await new Promise((resolve) => setTimeout(resolve, 50));
      sendJson({
        type: "append",
        event: {
          id: "evt-mail",
          matchId: "demo-ws",
          schemaversion: 3,
          deviceId: "namn@example.com",
          deviceSeq: 1,
          actorRole: "ovr",
          actorPseudonym: "p-abc",
          recordedAt: "2026-12-22T18:00:00.000Z",
          type: "match_ready",
        },
      });
      await new Promise((resolve) => setTimeout(resolve, 80));
      expect(messages.join("")).toContain("ERR_CONTACT");
      expect(store.sessions.get(token)?.lastHeartbeatMs).toBeGreaterThan(1);
      socket.end();
    });
  });
});
