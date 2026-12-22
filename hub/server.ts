import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { HubStore } from "./store.ts";
import { runHubRetention } from "./retentionJob.ts";
import type { PilotEvent } from "../src/domain/events.ts";
import type { PilotRole } from "../src/domain/roles.ts";
import { isPilotRole } from "../src/domain/roles.ts";
import { isSafeMatchId } from "./matchId.ts";
import { retentionRequestAllowed } from "./access.ts";

const dataDir = process.env.OVR_DATA_DIR ?? "/data";
const port = Number(process.env.OVR_HUB_PORT ?? "8787");
const MAX_BODY = 64 * 1024;
let defaultStore: HubStore | null = null;

function hubStore(): HubStore {
  if (!defaultStore) defaultStore = new HubStore(dataDir);
  return defaultStore;
}

function send(res: ServerResponse, status: number, body: unknown): void {
  const json = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
  res.end(json);
}

async function readBody(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = chunk as Buffer;
    size += buf.length;
    if (size > MAX_BODY) throw new Error("BODY_TOO_LARGE");
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
}

function sessionFrom(req: IncomingMessage, hub: HubStore) {
  const token = req.headers["x-ovr-session"];
  if (typeof token !== "string") return null;
  return hub.sessions.get(token) ?? null;
}

function validCreateBody(body: Record<string, unknown>): body is {
  matchId: string;
  dataMode: "demo" | "live";
  homeName: string;
  awayName: string;
  rulesVersion: string;
  clockInput?: "simulated" | "manual";
} {
  return (
    isSafeMatchId(body.matchId) &&
    (body.dataMode === "demo" || body.dataMode === "live") &&
    typeof body.homeName === "string" &&
    body.homeName.length > 0 &&
    body.homeName.length <= 80 &&
    typeof body.awayName === "string" &&
    body.awayName.length > 0 &&
    body.awayName.length <= 80 &&
    typeof body.rulesVersion === "string" &&
    body.rulesVersion.length > 0 &&
    (body.clockInput === undefined || body.clockInput === "simulated" || body.clockInput === "manual")
  );
}

export function createHubServer(hub?: HubStore) {
  const active = hub ?? hubStore();
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? "/", "http://hub.local");
      if (req.method === "GET" && url.pathname === "/api/health") {
        send(res, 200, { ok: true, dataMode: "demo" });
        return;
      }
      if (req.method === "GET" && url.pathname === "/api/retention") {
        const session = sessionFrom(req, active);
        if (!retentionRequestAllowed(req, session)) {
          send(res, 403, { ok: false, code: "ERR_ROLE" });
          return;
        }
        send(res, 200, runHubRetention(active, Date.now()));
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/matches") {
        const body = (await readBody(req)) as Record<string, unknown>;
        if (!validCreateBody(body)) {
          send(res, 400, { ok: false, code: "ERR_SCHEMA" });
          return;
        }
        const created = active.createMatch(body, new Date().toISOString(), body.clockInput ?? "simulated");
        if (!created.ok) {
          send(res, created.message === "Ogiltigt matchId." ? 400 : 403, created);
          return;
        }
        send(res, 201, created);
        return;
      }
      if (req.method === "POST" && url.pathname === "/api/session") {
        const body = (await readBody(req)) as { matchId?: unknown; role?: unknown; deviceId?: unknown };
        if (!isSafeMatchId(body.matchId) || !isPilotRole(body.role) || typeof body.deviceId !== "string" || body.deviceId.length === 0) {
          send(res, 400, { ok: false, code: "ERR_SCHEMA" });
          return;
        }
        if (!active.matchExists(body.matchId)) {
          send(res, 404, { ok: false, code: "MATCH_NOT_FOUND" });
          return;
        }
        const token = randomBytes(32).toString("hex");
        active.sessions.set(token, {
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
        const session = sessionFrom(req, active);
        if (!session) {
          send(res, 401, { ok: false });
          return;
        }
        session.lastHeartbeatMs = Date.now();
        send(res, 200, { ok: true });
        return;
      }
      const eventsMatch = /^\/api\/matches\/([^/]+)\/events$/.exec(url.pathname);
      if (eventsMatch) {
        const matchId = decodeURIComponent(eventsMatch[1] ?? "");
        if (!isSafeMatchId(matchId)) {
          send(res, 400, { ok: false, code: "INVALID_MATCH_ID" });
          return;
        }
        const session = sessionFrom(req, active);
        if (!session || session.matchId !== matchId) {
          send(res, 401, { ok: false, code: "ERR_ROLE" });
          return;
        }
        if (req.method === "GET") {
          send(res, 200, { events: active.readEvents(matchId) });
          return;
        }
        if (req.method === "POST") {
          const event = (await readBody(req)) as PilotEvent;
          if (event.matchId !== matchId) {
            send(res, 409, { ok: false, code: "ERR_MATCH" });
            return;
          }
          const result = active.appendEvent(event, session, Date.now());
          if (!result.ok) {
            send(res, 409, result);
            return;
          }
          send(res, 200, result);
          return;
        }
      }
      send(res, 404, { ok: false });
    } catch (error) {
      const message = error instanceof Error ? error.message : "error";
      if (message === "BODY_TOO_LARGE") {
        send(res, 413, { ok: false, code: "BODY_TOO_LARGE" });
        return;
      }
      if (message === "INVALID_MATCH_ID" || message === "MATCH_NOT_FOUND") {
        send(res, message === "MATCH_NOT_FOUND" ? 404 : 400, { ok: false, code: message });
        return;
      }
      send(res, 500, { ok: false, message: "error" });
    }
  });
}

if (process.env.VITEST !== "true" && process.env.OVR_HUB_AUTOSTART !== "0") {
  const store = hubStore();
  runHubRetention(store, Date.now());
  setInterval(() => runHubRetention(store, Date.now()), 60_000);
  createHubServer(store).listen(port, process.env.OVR_HUB_HOST ?? "127.0.0.1");
}
