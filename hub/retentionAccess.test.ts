import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createHubServer } from "./server.ts";
import { HubStore } from "./store.ts";

async function withServer(run: (base: string) => Promise<void>): Promise<void> {
  const store = new HubStore(mkdtempSync(join(tmpdir(), "ovr-retention-")));
  const server = createHubServer(store);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no port");
  try {
    await run("http://127.0.0.1:" + address.port);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

async function createDemo(base: string): Promise<void> {
  const res = await fetch(base + "/api/matches", {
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
  expect(res.status).toBe(201);
}

async function sessionToken(base: string, role: string): Promise<string> {
  const res = await fetch(base + "/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ matchId: "demo-001", role, deviceId: "device-" + role }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { token: string };
  return body.token;
}

describe("GET /api/retention", () => {
  it("tillåts från localhost utan session", async () => {
    await withServer(async (base) => {
      const res = await fetch(base + "/api/retention");
      expect(res.status).toBe(200);
    });
  });

  it("nekas när Caddy vidarebefordrar en LAN-klient utan sekreterarsession", async () => {
    await withServer(async (base) => {
      const res = await fetch(base + "/api/retention", {
        headers: { "x-forwarded-for": "192.168.1.40" },
      });
      expect(res.status).toBe(403);
    });
  });

  it("tillåts för en giltig sekreterarsession även via LAN", async () => {
    await withServer(async (base) => {
      await createDemo(base);
      const token = await sessionToken(base, "ovr");
      const res = await fetch(base + "/api/retention", {
        headers: { "x-forwarded-for": "192.168.1.40", "x-ovr-session": token },
      });
      expect(res.status).toBe(200);
    });
  });

  it("nekas för tidtagarens session via LAN", async () => {
    await withServer(async (base) => {
      await createDemo(base);
      const token = await sessionToken(base, "tidtagare");
      const res = await fetch(base + "/api/retention", {
        headers: { "x-forwarded-for": "192.168.1.40", "x-ovr-session": token },
      });
      expect(res.status).toBe(403);
    });
  });
});
