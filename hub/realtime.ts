import { createHash } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import type { PilotEvent } from "../src/domain/events.ts";
import { hubClockState, type HubClockState } from "./clockState.ts";
import type { HubStore, StoredEvent } from "./store.ts";

const WS_MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";

interface Client {
  socket: Duplex;
  matchId: string;
  token: string;
  buffer: Buffer;
}

function acceptKey(key: string): string {
  return createHash("sha1").update(key + WS_MAGIC).digest("base64");
}

function encodeText(text: string): Buffer {
  const payload = Buffer.from(text, "utf8");
  if (payload.length < 126) {
    return Buffer.concat([Buffer.from([0x81, payload.length]), payload]);
  }
  const header = Buffer.alloc(4);
  header[0] = 0x81;
  header[1] = 126;
  header.writeUInt16BE(payload.length, 2);
  return Buffer.concat([header, payload]);
}

function decodeFrames(buffer: Buffer): { messages: string[]; rest: Buffer; closed: boolean } {
  const messages: string[] = [];
  let offset = 0;
  let closed = false;
  while (offset + 2 <= buffer.length) {
    const first = buffer[offset] ?? 0;
    const second = buffer[offset + 1] ?? 0;
    const opcode = first & 0x0f;
    const masked = (second & 0x80) !== 0;
    let length = second & 0x7f;
    let header = 2;
    if (length === 126) {
      if (offset + 4 > buffer.length) break;
      length = buffer.readUInt16BE(offset + 2);
      header = 4;
    } else if (length === 127) {
      closed = true;
      break;
    }
    const maskLen = masked ? 4 : 0;
    if (offset + header + maskLen + length > buffer.length) break;
    const mask = masked ? buffer.subarray(offset + header, offset + header + 4) : null;
    const payload = Buffer.from(buffer.subarray(offset + header + maskLen, offset + header + maskLen + length));
    if (mask) {
      for (let i = 0; i < payload.length; i++) payload[i] = (payload[i] ?? 0) ^ (mask[i % 4] ?? 0);
    }
    offset += header + maskLen + length;
    if (opcode === 0x8) {
      closed = true;
      break;
    }
    if (opcode === 0x1) messages.push(payload.toString("utf8"));
  }
  return { messages, rest: buffer.subarray(offset), closed };
}

export class HubRealtime {
  private readonly clients = new Set<Client>();
  private readonly timer: NodeJS.Timeout;
  private readonly store: HubStore;

  constructor(store: HubStore) {
    this.store = store;
    this.timer = setInterval(() => this.broadcastClocks(), 1000);
    this.timer.unref();
  }

  stop(): void {
    clearInterval(this.timer);
    for (const client of this.clients) client.socket.destroy();
    this.clients.clear();
  }

  handleUpgrade(req: IncomingMessage, socket: Duplex): void {
    const url = new URL(req.url ?? "/", "http://hub.local");
    if (url.pathname !== "/api/ws") {
      socket.destroy();
      return;
    }
    const key = req.headers["sec-websocket-key"];
    if (typeof key !== "string") {
      socket.destroy();
      return;
    }
    socket.write(
      "HTTP/1.1 101 Switching Protocols\r\n" +
        "Upgrade: websocket\r\n" +
        "Connection: Upgrade\r\n" +
        "Sec-WebSocket-Accept: " +
        acceptKey(key) +
        "\r\n\r\n"
    );
    const client: Client = { socket, matchId: "", token: "", buffer: Buffer.alloc(0) };
    this.clients.add(client);
    socket.on("data", (chunk: Buffer) => this.onData(client, chunk));
    socket.on("close", () => this.clients.delete(client));
    socket.on("error", () => this.clients.delete(client));
  }

  broadcastMatch(matchId: string, event: StoredEvent): void {
    const clock = hubClockState(this.store, matchId, Date.now());
    const payload = JSON.stringify({ type: "event", event, clock });
    for (const client of this.clients) {
      if (client.matchId === matchId) this.send(client, payload);
    }
  }

  private broadcastClocks(): void {
    const seen = new Set<string>();
    for (const client of this.clients) {
      if (!client.matchId || seen.has(client.matchId)) continue;
      seen.add(client.matchId);
      if (!this.store.matchExists(client.matchId)) continue;
      const clock = hubClockState(this.store, client.matchId, Date.now());
      if (!clock.clockRunning) continue;
      const payload = JSON.stringify({ type: "clock", clock });
      for (const peer of this.clients) {
        if (peer.matchId === client.matchId) this.send(peer, payload);
      }
    }
  }

  private onData(client: Client, chunk: Buffer): void {
    client.buffer = Buffer.concat([client.buffer, chunk]);
    const decoded = decodeFrames(client.buffer);
    client.buffer = decoded.rest;
    if (decoded.closed) {
      client.socket.end();
      this.clients.delete(client);
      return;
    }
    for (const message of decoded.messages) this.onMessage(client, message);
  }

  private onMessage(client: Client, raw: string): void {
    let body: { type?: string; token?: string; matchId?: string; afterSeq?: number; event?: PilotEvent };
    try {
      body = JSON.parse(raw) as typeof body;
    } catch {
      this.send(client, JSON.stringify({ type: "error", code: "ERR_SCHEMA" }));
      return;
    }
    if (body.type === "hello") {
      const session = typeof body.token === "string" ? this.store.sessions.get(body.token) : undefined;
      if (!session || session.matchId !== body.matchId || !this.store.matchExists(session.matchId)) {
        this.send(client, JSON.stringify({ type: "error", code: "ERR_ROLE" }));
        client.socket.end();
        return;
      }
      client.matchId = session.matchId;
      client.token = body.token ?? "";
      session.lastHeartbeatMs = Date.now();
      const afterSeq = typeof body.afterSeq === "number" ? body.afterSeq : 0;
      const events = this.store.readEvents(session.matchId).filter((event) => event.hubSeq > afterSeq);
      const clock = hubClockState(this.store, session.matchId, Date.now());
      this.send(
        client,
        JSON.stringify({
          type: "snapshot",
          events,
          clock,
          meta: this.store.readMeta(session.matchId),
          pseudonym: session.pseudonym,
          role: session.role,
        })
      );
      return;
    }
    if (body.type === "append") {
      const active = this.store.sessions.get(client.token);
      if (!active || active.matchId !== client.matchId || !body.event) {
        this.send(client, JSON.stringify({ type: "error", code: "ERR_ROLE" }));
        return;
      }
      const result = this.store.appendEvent(body.event, active, Date.now());
      if (!result.ok) {
        this.send(client, JSON.stringify({ type: "nack", eventId: body.event.id, code: result.code, message: result.message }));
        return;
      }
      this.send(client, JSON.stringify({ type: "ack", eventId: result.event.id, event: result.event }));
      this.broadcastMatch(active.matchId, result.event);
      return;
    }
    if (body.type === "ping") {
      this.send(client, JSON.stringify({ type: "pong", clock: client.matchId ? hubClockState(this.store, client.matchId, Date.now()) : null }));
    }
  }

  private send(client: Client, text: string): void {
    if (client.socket.destroyed) return;
    client.socket.write(encodeText(text));
  }
}

export type { HubClockState };
