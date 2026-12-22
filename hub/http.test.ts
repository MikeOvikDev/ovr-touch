import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createHubServer } from "./server.ts";
import { HubStore } from "./store.ts";

async function withServer(run: (base: string, store: HubStore) => Promise<void>): Promise<void> {
  const store = new HubStore(mkdtempSync(join(tmpdir(), "ovr-http-")));
  const server = createHubServer(store);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  try {
    await run("http://127.0.0.1:" + address.port, store);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

describe("hubbens HTTP-API", () => {
  it("P8-1 svarar 400 på path traversal i matchId", async () => {
    await withServer(async (base) => {
      const res = await fetch(base + "/api/matches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          matchId: "../escape",
          dataMode: "demo",
          homeName: "Hemmalaget",
          awayName: "Bortalaget",
          rulesVersion: "SIF-2025-2026-r1",
        }),
      });
      expect(res.status).toBe(400);
    });
  });

  it("P8-2 GET events kräver session för samma match och token är oförutsägbar", async () => {
    await withServer(async (base) => {
      await fetch(base + "/api/matches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          matchId: "demo-001",
          dataMode: "demo",
          homeName: "Hemmalaget",
          awayName: "Bortalaget",
          rulesVersion: "SIF-2025-2026-r1",
        }),
      });
      const noSession = await fetch(base + "/api/matches/demo-001/events");
      expect(noSession.status).toBe(401);
      const sessionRes = await fetch(base + "/api/session", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ matchId: "demo-001", role: "ovr", deviceId: "device-1" }),
      });
      const session = (await sessionRes.json()) as { token: string };
      expect(session.token).toMatch(/^[0-9a-f]{64}$/);
      expect(session.token.includes("demo-001")).toBe(false);
      const ok = await fetch(base + "/api/matches/demo-001/events", {
        headers: { "x-ovr-session": session.token },
      });
      expect(ok.status).toBe(200);
    });
  });

  it("P8-2 readBody avvisar för stor kropp", async () => {
    await withServer(async (base) => {
      const res = await fetch(base + "/api/matches", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "x".repeat(70 * 1024),
      });
      expect(res.status).toBe(413);
    });
  });
});
