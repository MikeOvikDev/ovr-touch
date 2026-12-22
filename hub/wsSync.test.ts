import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { PilotEvent } from "../src/domain/events.ts";
import type { PilotRole } from "../src/domain/roles.ts";
import { createHubServer } from "./server.ts";
import { HubStore } from "./store.ts";

interface HubMessage {
  type: string;
  events?: Array<PilotEvent & { hubSeq: number }>;
  event?: PilotEvent & { hubSeq: number };
  clock?: { remainingSec: number; clockRunning: boolean; lastHubSeq: number; mode: string };
  code?: string;
  pseudonym?: string;
}

class TestClient {
  readonly messages: HubMessage[] = [];
  private readonly socket: WebSocket;

  constructor(url: string) {
    this.socket = new WebSocket(url);
    this.socket.addEventListener("message", (event) => {
      this.messages.push(JSON.parse(String(event.data)) as HubMessage);
    });
  }

  async open(): Promise<void> {
    if (this.socket.readyState === WebSocket.OPEN) return;
    await new Promise<void>((resolve, reject) => {
      this.socket.addEventListener("open", () => resolve());
      this.socket.addEventListener("error", () => reject(new Error("ws")));
    });
  }

  send(body: unknown): void {
    this.socket.send(JSON.stringify(body));
  }

  close(): void {
    this.socket.close();
  }

  async waitFor(predicate: (message: HubMessage) => boolean, label: string): Promise<HubMessage> {
    const started = Date.now();
    while (Date.now() - started < 4000) {
      const found = this.messages.find(predicate);
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw new Error("timeout " + label + " " + JSON.stringify(this.messages));
  }
}

async function withHub(run: (base: string, ws: string) => Promise<void>): Promise<void> {
  const store = new HubStore(mkdtempSync(join(tmpdir(), "ovr-ws-")));
  const server = createHubServer(store);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  try {
    await run("http://127.0.0.1:" + address.port, "ws://127.0.0.1:" + address.port + "/api/ws");
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

async function session(base: string, role: PilotRole, deviceId: string): Promise<{ token: string; pseudonym: string }> {
  const res = await fetch(base + "/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ matchId: "demo-ws", role, deviceId }),
  });
  expect(res.status).toBe(200);
  return (await res.json()) as { token: string; pseudonym: string };
}

function event(partial: Partial<PilotEvent> & Pick<PilotEvent, "type" | "actorRole" | "actorPseudonym">): PilotEvent {
  return {
    id: partial.id ?? crypto.randomUUID(),
    matchId: "demo-ws",
    schemaversion: 3,
    deviceId: "dev",
    deviceSeq: 1,
    recordedAt: new Date().toISOString(),
    ...partial,
  };
}

describe("hubbens WSS-synk", () => {
  it("fem klienter i olika roller får samma logg och klocka", async () => {
    await withHub(async (base, wsUrl) => {
      const created = await fetch(base + "/api/matches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          matchId: "demo-ws",
          dataMode: "demo",
          homeName: "Hemmalaget",
          awayName: "Bortalaget",
          rulesVersion: "SIF-2025-2026-r1",
        }),
      });
      expect(created.status).toBe(201);

      const roles: PilotRole[] = ["ovr", "tidtagare", "speaker", "boxSekretariat", "boxBortre"];
      const sessions: Array<{ role: PilotRole; token: string; pseudonym: string }> = [];
      for (const role of roles) sessions.push({ role, ...(await session(base, role, "device-" + role)) });
      expect(new Set(sessions.map((item) => item.pseudonym)).size).toBe(5);

      const clients = sessions.map(() => new TestClient(wsUrl));
      await Promise.all(clients.map((client) => client.open()));
      clients.forEach((client, index) => {
        const current = sessions[index];
        client.send({ type: "hello", token: current?.token, matchId: "demo-ws", afterSeq: 0 });
      });
      await Promise.all(clients.map((client) => client.waitFor((message) => message.type === "snapshot", "snapshot")));

      const secretary = sessions[0];
      const timekeeper = sessions[1];
      clients[0]?.send({
        type: "append",
        event: event({ type: "match_ready", actorRole: "ovr", actorPseudonym: secretary?.pseudonym ?? "" }),
      });
      await Promise.all(clients.map((client) => client.waitFor((message) => message.type === "event" && message.event?.type === "match_ready", "ready")));

      clients[1]?.send({
        type: "append",
        event: event({
          type: "clock",
          clockKind: "start",
          remainingSec: 1200,
          period: "P1",
          actorRole: "tidtagare",
          actorPseudonym: timekeeper?.pseudonym ?? "",
        }),
      });
      const clocks = await Promise.all(
        clients.map((client) => client.waitFor((message) => message.type === "event" && message.event?.clockKind === "start", "start"))
      );
      const seqs = clocks.map((message) => message.clock?.lastHubSeq);
      const running = clocks.map((message) => message.clock?.clockRunning);
      expect(new Set(seqs).size).toBe(1);
      expect(running.every((value) => value === true)).toBe(true);

      const box = sessions[3];
      clients[3]?.send({
        type: "append",
        event: event({
          type: "shot",
          side: "sekretariat",
          team: "home",
          period: "P1",
          actorRole: "boxSekretariat",
          actorPseudonym: box?.pseudonym ?? "",
        }),
      });
      await Promise.all(clients.map((client) => client.waitFor((message) => message.type === "event" && message.event?.type === "shot", "shot")));

      clients[0]?.send({
        type: "append",
        event: event({
          type: "goal",
          team: "home",
          playerNo: 11,
          period: "P1",
          actorRole: "ovr",
          actorPseudonym: secretary?.pseudonym ?? "",
        }),
      });
      const nack = await clients[0]?.waitFor((message) => message.type === "nack", "goal locked");
      expect(["ERR_CLOCK_RUNNING_INPUT_LOCKED", "INPUT_WINDOW_CLOSED"]).toContain(nack?.code);

      clients[1]?.send({
        type: "append",
        event: event({
          id: crypto.randomUUID(),
          type: "clock",
          clockKind: "stop",
          remainingSec: 1190,
          period: "P1",
          actorRole: "tidtagare",
          actorPseudonym: timekeeper?.pseudonym ?? "",
        }),
      });
      await Promise.all(clients.map((client) => client.waitFor((message) => message.type === "event" && message.event?.clockKind === "stop", "stop")));

      clients[0]?.send({
        type: "append",
        event: event({
          type: "goal",
          team: "home",
          playerNo: 11,
          period: "P1",
          actorRole: "ovr",
          actorPseudonym: secretary?.pseudonym ?? "",
        }),
      });
      const goals = await Promise.all(clients.map((client) => client.waitFor((message) => message.type === "event" && message.event?.type === "goal", "goal")));
      expect(new Set(goals.map((message) => message.event?.id)).size).toBe(1);
      expect(goals.every((message) => message.clock?.clockRunning === false)).toBe(true);

      const speaker = clients[2];
      const lastSeq = goals[0]?.event?.hubSeq ?? 0;
      speaker?.close();
      const again = new TestClient(wsUrl);
      await again.open();
      again.send({ type: "hello", token: sessions[2]?.token, matchId: "demo-ws", afterSeq: 0 });
      const caught = await again.waitFor((message) => message.type === "snapshot", "catch-up");
      expect(caught.events?.some((item) => item.type === "goal")).toBe(true);
      expect(caught.clock?.lastHubSeq).toBe(lastSeq);
      again.close();
      for (const client of clients) client.close();
    });
  });

  it("P2 ger unik pseudonym per match och live-läge vägras", async () => {
    await withHub(async (base) => {
      const live = await fetch(base + "/api/matches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          matchId: "live-ws",
          dataMode: "live",
          homeName: "Hemmalaget",
          awayName: "Bortalaget",
          rulesVersion: "SIF-2025-2026-r1",
        }),
      });
      expect(live.status).toBe(403);
      expect(((await live.json()) as { code: string }).code).toBe("HW_KEY_REQUIRED");

      await fetch(base + "/api/matches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          matchId: "demo-ws",
          dataMode: "demo",
          homeName: "Hemmalaget",
          awayName: "Bortalaget",
          rulesVersion: "SIF-2025-2026-r1",
        }),
      });
      const first = await session(base, "tidtagare", "same-device");
      const second = await session(base, "tidtagare", "same-device");
      expect(first.pseudonym).not.toBe(second.pseudonym);
      expect(first.pseudonym.startsWith("p-")).toBe(true);

      const contact = await fetch(base + "/api/matches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          matchId: "demo-mail",
          dataMode: "demo",
          homeName: "namn@example.com",
          awayName: "Bortalaget",
          rulesVersion: "SIF-2025-2026-r1",
        }),
      });
      expect(contact.status).toBe(400);
    });
  });
});
