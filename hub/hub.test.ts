import { mkdtempSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ev, resetFixtureSeq } from "../src/domain/testFixtures.ts";
import { verifyChain } from "./hashChain.ts";
import { detectKeyBinding } from "./keys.ts";
import { isSafeMatchId } from "./matchId.ts";
import { HubStore } from "./store.ts";
import { runHubRetention } from "./retentionJob.ts";

function tempStore(): HubStore {
  return new HubStore(mkdtempSync(join(tmpdir(), "ovr-hub-")));
}

function demoMatch(store: HubStore, matchId = "demo-001"): void {
  store.createMatch(
    {
      matchId,
      dataMode: "demo",
      homeName: "Hemmalaget",
      awayName: "Bortalaget",
      rulesVersion: "SIF-2025-2026-r1",
    },
    "2026-12-22T10:00:00.000Z"
  );
}

describe("hubb", () => {
  it("12 och 13 vägrar skarp match utan hårdvarunyckel", () => {
    const store = tempStore();
    expect(detectKeyBinding().hardwareBound).toBe(false);
    const result = store.createMatch(
      {
        matchId: "live-hub",
        dataMode: "live",
        homeName: "Hemmalaget",
        awayName: "Bortalaget",
        rulesVersion: "SIF-2025-2026-r1",
      },
      "2026-12-22T10:00:00.000Z"
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("HW_KEY_REQUIRED");
  });

  it("P8-1 avvisar path traversal i matchId", () => {
    expect(isSafeMatchId("../etc/passwd")).toBe(false);
    expect(isSafeMatchId("demo/../x")).toBe(false);
    const store = tempStore();
    expect(() =>
      store.createMatch(
        {
          matchId: "../escape",
          dataMode: "demo",
          homeName: "Hemmalaget",
          awayName: "Bortalaget",
          rulesVersion: "SIF-2025-2026-r1",
        },
        "2026-12-22T10:00:00.000Z"
      )
    ).toThrow(/INVALID_MATCH_ID/);
  });

  it("P8-2 session för en match får inte skriva till en annan", () => {
    resetFixtureSeq();
    const store = tempStore();
    demoMatch(store, "demo-a");
    demoMatch(store, "demo-b");
    const session = {
      matchId: "demo-a",
      role: "ovr" as const,
      pseudonym: "p-ovr",
      deviceId: "dev-1",
      lastHeartbeatMs: Date.now(),
    };
    const denied = store.appendEvent(
      ev({ id: "e-ready", type: "match_ready", actorRole: "ovr", actorPseudonym: "p-ovr", matchId: "demo-b" }),
      session,
      Date.now()
    );
    expect(denied.ok).toBe(false);
    if (!denied.ok) expect(denied.code).toBe("ERR_MATCH");
  });

  it("P8-3 detectKeyBinding är alltid false", () => {
    expect(detectKeyBinding()).toEqual({ hardwareBound: false });
    const source = readFileSync(new URL("./keys.ts", import.meta.url), "utf8");
    expect(source.includes("/dev/tpm")).toBe(false);
    expect(source.includes("process.env")).toBe(false);
  });

  it("sparar händelser i matchfilen med hashkedja och kanonisk idempotens", () => {
    resetFixtureSeq();
    const store = tempStore();
    demoMatch(store);
    const session = {
      matchId: "demo-001",
      role: "ovr" as const,
      pseudonym: "p-ovr",
      deviceId: "dev-1",
      lastHeartbeatMs: Date.now(),
    };
    const ready = ev({ id: "e-ready", type: "match_ready", actorRole: "ovr", actorPseudonym: "p-ovr" });
    const first = store.appendEvent(ready, session, Date.now());
    expect(first.ok).toBe(true);
    if (first.ok) expect(first.event.unverifiedRole).toBe(true);
    const again = store.appendEvent({ ...ready, recordedAt: ready.recordedAt }, session, Date.now());
    expect(again.ok).toBe(true);
    const events = store.readEvents("demo-001");
    expect(verifyChain("demo-001", events)).toBe(true);
    expect(existsSync(store.matchDbPath("demo-001"))).toBe(true);
    const raw = readFileSync(store.matchDbPath("demo-001"));
    expect(raw.includes(Buffer.from("match_ready"))).toBe(false);
  });

  it("6 hubben avvisar announcement_trigger utanför manuellt läge", () => {
    resetFixtureSeq();
    const store = tempStore();
    demoMatch(store);
    const ovr = {
      matchId: "demo-001",
      role: "ovr" as const,
      pseudonym: "p-ovr",
      deviceId: "dev-1",
      lastHeartbeatMs: Date.now(),
    };
    store.appendEvent(ev({ id: "e-ready", type: "match_ready", actorRole: "ovr", actorPseudonym: "p-ovr" }), ovr, Date.now());
    const tid = { ...ovr, role: "tidtagare" as const, pseudonym: "p-tidtagare" };
    store.appendEvent(
      ev({
        id: "e-start",
        type: "clock",
        clockKind: "start",
        actorRole: "tidtagare",
        actorPseudonym: "p-tidtagare",
        remainingSec: 1200,
      }),
      tid,
      Date.now()
    );
    const denied = store.appendEvent(
      ev({
        id: "e-trig",
        type: "announcement_trigger",
        actorRole: "tidtagare",
        actorPseudonym: "p-tidtagare",
        kind: "one_minute_left",
      }),
      tid,
      Date.now()
    );
    expect(denied.ok).toBe(false);
  });

  it("3c och P8-4 gallrar matchfil och nyckel, och filen går inte att läsa utan nyckel", () => {
    const store = tempStore();
    store.createMatch(
      {
        matchId: "demo-old",
        dataMode: "demo",
        homeName: "Hemmalaget",
        awayName: "Bortalaget",
        rulesVersion: "SIF-2025-2026-r1",
      },
      "2026-12-01T10:00:00.000Z"
    );
    const path = store.matchDbPath("demo-old");
    const keyPath = store.keys.wrappedPath("demo-old");
    const copy = readFileSync(path);
    const created = Date.parse("2026-12-01T10:00:00.000Z");
    const result = runHubRetention(store, created + 14 * 24 * 60 * 60 * 1000 + 60_000);
    expect(result.purged).toContain("demo-old");
    expect(existsSync(path)).toBe(false);
    expect(existsSync(path + "-wal")).toBe(false);
    expect(existsSync(path + "-shm")).toBe(false);
    expect(existsSync(keyPath)).toBe(false);
    writeFileSync(path, copy);
    expect(store.tryDecryptWithoutKey("demo-old")).toBe(false);
  });

  it("P8-5 security_log har bara tid, match_id, role och pseudonym", () => {
    const store = tempStore();
    const cols = store.securityDb.prepare("PRAGMA table_info(security_log)").all() as Array<{ name: string }>;
    expect(cols.map((col) => col.name).sort()).toEqual(["at", "id", "match_id", "pseudonym", "role"]);
  });

  it("P8-9 varnar 48 h före 14-dagarsgränsen", () => {
    const store = tempStore();
    store.createMatch(
      {
        matchId: "demo-warn",
        dataMode: "demo",
        homeName: "Hemmalaget",
        awayName: "Bortalaget",
        rulesVersion: "SIF-2025-2026-r1",
      },
      "2026-12-01T10:00:00.000Z"
    );
    const created = Date.parse("2026-12-01T10:00:00.000Z");
    const result = runHubRetention(store, created + 12 * 24 * 60 * 60 * 1000);
    expect(result.warnings).toContain("demo-warn");
    expect(result.purged).not.toContain("demo-warn");
  });

  it("migrering vägras när matchfil finns och lämnar filen orörd", () => {
    const store = tempStore();
    demoMatch(store, "demo-keep");
    const before = readFileSync(store.matchDbPath("demo-keep"));
    const result = store.refuseMigrateIfMatchesExist();
    expect(result.ok).toBe(false);
    expect(readFileSync(store.matchDbPath("demo-keep")).equals(before)).toBe(true);
  });
});
