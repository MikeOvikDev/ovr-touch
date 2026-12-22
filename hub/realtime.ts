import { createHash } from "node:crypto";
import type { IncomingMessage } from "node:http";
import type { Duplex } from "node:stream";
import type { PilotEvent } from "../src/domain/events.ts";
import { hubClockState, type HubClockState } from "./clockState.ts";
import { containsContactDetail } from "./contactGuard.ts";
import type { HubStore, StoredEvent } from "./store.ts";

const WS_MAGIC = "258EAFA5-E914-47DA-95CA-C5AB0DC85B11";
export const MAX_WS_FRAME_BYTES = 1024 * 1024;
const CLOCK_BROADCAST_MS = 12_000;

interface Client {
  socket: Duplex;
  matchId: string;
  token: string;
  buffer: Buffer;
}

function acceptKey(key: string): string {
  return createHash("sha1").update(key + WS_MAGIC).digest("base64");
}

export function encodeFrame(opcode: number, payload: Buffer): Buffer {
  if (payload.length > MAX_WS_FRAME_BYTES) throw new Error("FRAME_TOO_LARGE");
  if (payload.length < 126) {
    return Buffer.concat([Buffer.from([0x80 | opcode, payload.length]), payload]);
  }
  if (payload.length < 65536) {
    const header = Buffer.alloc(4);
    header[0] = 0x80 | opcode;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
    return Buffer.concat([header, payload]);
  }
  const header = Buffer.alloc(10);
  header[0] = 0x80 | opcode;
  header[1] = 127;
  header.writeBigUInt64BE(BigInt(payload.length), 2);
  return Buffer.concat([header, payload]);
}

export function encodeText(text: string): Buffer {
  return encodeFrame(0x1, Buffer.from(text, "utf8"));
}

function encodeClose(code: number): Buffer {
  const payload = Buffer.alloc(2);
  payload.writeUInt16BE(code, 0);
  return encodeFrame(0x8, payload);
}

export function decodeFrames(buffer: Buffer): {
  messages: string[];
  pings: Buffer[];
  rest: Buffer;
  closed: boolean;
  tooBig: boolean;
} {
  const messages: string[] = [];
  const pings: Buffer[] = [];
  let offset = 0;
  let closed = false;
  let tooBig = false;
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
      if (offset + 10 > buffer.length) break;
      const wide = buffer.readBigUInt64BE(offset + 2);
      if (wide > BigInt(MAX_WS_FRAME_BYTES)) {
        tooBig = true;
        break;
      }
      length = Number(wide);
      header = 10;
    }
    if (length > MAX_WS_FRAME_BYTES) {
      tooBig = true;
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
    if (opcode === 0x9) pings.push(payload);
    if (opcode === 0x1) messages.push(payload.toString("utf8"));
  }
  return { messages, pings, rest: buffer.subarray(offset), closed, tooBig };
}

export class HubRealtime {
  private readonly clients = new Set<Client>();
  private readonly timer: NodeJS.Timeout;
  private readonly store: HubStore;

  constructor(store: HubStore) {
    this.store = store;
    this.timer = setInterval(() => this.broadcastClocks(), CLOCK_BROADCAST_MS);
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
    if (client.buffer.length > MAX_WS_FRAME_BYTES + 14) {
      this.closeTooBig(client);
      return;
    }
    const decoded = decodeFrames(client.buffer);
    client.buffer = decoded.rest;
    if (decoded.tooBig) {
      this.closeTooBig(client);
      return;
    }
    for (const ping of decoded.pings) {
      if (!client.socket.destroyed) client.socket.write(encodeFrame(0xa, ping));
    }
    if (decoded.closed) {
      client.socket.end();
      this.clients.delete(client);
      return;
    }
    for (const message of decoded.messages) this.onMessage(client, message);
  }

  private closeTooBig(client: Client): void {
    if (!client.socket.destroyed) client.socket.write(encodeClose(1009));
    client.socket.end();
    this.clients.delete(client);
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
      active.lastHeartbeatMs = Date.now();
      if (containsContactDetail(body.event)) {
        this.send(client, JSON.stringify({ type: "nack", eventId: body.event.id, code: "ERR_CONTACT", message: "E-post och telefonnummer tas inte emot." }));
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
      const active = this.store.sessions.get(client.token);
      if (active) active.lastHeartbeatMs = Date.now();
      this.send(client, JSON.stringify({ type: "pong", clock: client.matchId ? hubClockState(this.store, client.matchId, Date.now()) : null }));
    }
  }

  private send(client: Client, text: string): void {
    if (client.socket.destroyed) return;
    const payload = Buffer.from(text, "utf8");
    if (payload.length > MAX_WS_FRAME_BYTES) {
      this.closeTooBig(client);
      return;
    }
    client.socket.write(encodeText(text));
  }
}

export type { HubClockState };
