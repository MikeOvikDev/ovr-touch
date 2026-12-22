import { mkdtempSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createMatch } from "../src/domain/createMatch.ts";
import { ev, resetFixtureSeq } from "../src/domain/testFixtures.ts";
import { verifyChain } from "./hashChain.ts";
import { detectKeyBinding } from "./keys.ts";
import { HubStore } from "./store.ts";
import { runHubRetention } from "./retentionJob.ts";

function tempStore(): HubStore {
  return new HubStore(mkdtempSync(join(tmpdir(), "ovr-hub-")));
}

describe("hubb", () => {
  it("12 och 13 vägrar skarp match utan hårdvarunyckel", () => {
    const store = tempStore();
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
    expect(detectKeyBinding().hardwareBound).toBe(false);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("HW_KEY_REQUIRED");
    const again = createMatch(
      {
        matchId: "live-hub-2",
        dataMode: "live",
        homeName: "Hemmalaget",
        awayName: "Bortalaget",
        rulesVersion: "SIF-2025-2026-r1",
      },
      { hardwareBound: false }
    );
    expect(again.ok).toBe(false);
  });

  it("sparar händelser med hashkedja och samma event_id ger samma ACK", () => {
    resetFixtureSeq();
    const store = tempStore();
    store.createMatch(
      {
        matchId: "demo-001",
        dataMode: "demo",
        homeName: "Hemmalaget",
        awayName: "Bortalaget",
        rulesVersion: "SIF-2025-2026-r1",
      },
      "2026-12-22T10:00:00.000Z"
    );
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
    const again = store.appendEvent(ready, session, Date.now());
    expect(again.ok).toBe(true);
    const events = store.readEvents("demo-001");
    expect(verifyChain("demo-001", events)).toBe(true);
  });

  it("6 hubben avvisar announcement_trigger utanför manuellt läge", () => {
    resetFixtureSeq();
    const store = tempStore();
    store.createMatch(
      {
        matchId: "demo-001",
        dataMode: "demo",
        homeName: "Hemmalaget",
        awayName: "Bortalaget",
        rulesVersion: "SIF-2025-2026-r1",
      },
      "2026-12-22T10:00:00.000Z"
    );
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

  it("3c gallrar match utan match_ready efter 14 dagar och tar bort nyckel och fil", () => {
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
    const created = Date.parse("2026-12-01T10:00:00.000Z");
    const purged = runHubRetention(store, created + 14 * 24 * 60 * 60 * 1000 + 60_000);
    expect(purged).toContain("demo-old");
    expect(store.listMatchIds()).not.toContain("demo-old");
    expect(existsSync(store.keys.wrappedPath("demo-old"))).toBe(false);
    expect(existsSync(store.matchDbPath("demo-old"))).toBe(false);
  });

  it("migrering vägras när matchfil finns och lämnar filen orörd", () => {
    const store = tempStore();
    store.createMatch(
      {
        matchId: "demo-keep",
        dataMode: "demo",
        homeName: "Hemmalaget",
        awayName: "Bortalaget",
        rulesVersion: "SIF-2025-2026-r1",
      },
      "2026-12-22T10:00:00.000Z"
    );
    const before = readFileSync(store.matchDbPath("demo-keep"));
    const result = store.refuseMigrateIfMatchesExist();
    expect(result.ok).toBe(false);
    expect(readFileSync(store.matchDbPath("demo-keep")).equals(before)).toBe(true);
  });
});
