import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { HubStore } from "./store.ts";
import { runHubRetention } from "./retentionJob.ts";
import type { PilotEvent } from "../src/domain/events.ts";
import type { PilotRole } from "../src/domain/roles.ts";
import { isPilotRole } from "../src/domain/roles.ts";

const dataDir = process.env.OVR_DATA_DIR ?? "/data";
const port = Number(process.env.OVR_HUB_PORT ?? "8787");
const store = new HubStore(dataDir);

function send(res: ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(json);
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

function sessionFrom(req: IncomingMessage) {
  const token = req.headers["x-ovr-session"];
  if (typeof token !== "string") return null;
  return store.sessions.get(token) ?? null;
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://hub.local");
    if (req.method === "GET" && url.pathname === "/api/health") {
      send(res, 200, { ok: true, dataMode: "demo" });
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/matches") {
      const body = (await readBody(req)) as {
        matchId: string;
        dataMode: "demo" | "live";
        homeName: string;
        awayName: string;
        rulesVersion: string;
      };
      const created = store.createMatch(body, new Date().toISOString());
      if (!created.ok) {
        send(res, 403, created);
        return;
      }
      send(res, 201, created);
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/session") {
      const body = (await readBody(req)) as { matchId: string; role: string; deviceId: string };
      if (!isPilotRole(body.role)) {
        send(res, 400, { ok: false, code: "ERR_ROLE" });
        return;
      }
      const token = body.matchId + ":" + body.role + ":" + body.deviceId;
      store.sessions.set(token, {
        matchId: body.matchId,
        role: body.role as PilotRole,
        pseudonym: "p-" + body.role + "-" + body.deviceId.slice(0, 8),
        deviceId: body.deviceId,
        lastHeartbeatMs: Date.now(),
      });
      send(res, 200, { token, unverifiedRole: true });
      return;
    }
    if (req.method === "POST" && url.pathname === "/api/heartbeat") {
      const session = sessionFrom(req);
      if (!session) {
        send(res, 401, { ok: false });
        return;
      }
      session.lastHeartbeatMs = Date.now();
      send(res, 200, { ok: true });
      return;
    }
    const eventsMatch = /^\/api\/matches\/([^/]+)\/events$/.exec(url.pathname);
    if (eventsMatch && req.method === "GET") {
      send(res, 200, { events: store.readEvents(eventsMatch[1]!) });
      return;
    }
    if (eventsMatch && req.method === "POST") {
      const session = sessionFrom(req);
      if (!session) {
        send(res, 401, { ok: false, code: "ERR_ROLE" });
        return;
      }
      const event = (await readBody(req)) as PilotEvent;
      const result = store.appendEvent(event, session, Date.now());
      if (!result.ok) {
        send(res, 409, result);
        return;
      }
      send(res, 200, result);
      return;
    }
    send(res, 404, { ok: false });
  } catch (error) {
    send(res, 500, { ok: false, message: error instanceof Error ? error.message : "error" });
  }
});

runHubRetention(store, Date.now());
setInterval(() => runHubRetention(store, Date.now()), 60_000);
server.listen(port, "0.0.0.0");
