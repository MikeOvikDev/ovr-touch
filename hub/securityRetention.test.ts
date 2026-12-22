import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { runHubRetention } from "./retentionJob.ts";
import { HubStore } from "./store.ts";

const DAY = 24 * 60 * 60 * 1000;

describe("M2 gallring av security_log", () => {
  it("raderar poster äldre än 90 dagar och behåller 89 och 90 dagar", () => {
    const store = new HubStore(mkdtempSync(join(tmpdir(), "ovr-sec-")));
    const now = Date.parse("2026-12-22T12:00:00.000Z");
    store.writeSecurity("demo-89", "ovr", "p-89", now - 89 * DAY);
    store.writeSecurity("demo-90", "ovr", "p-90", now - 90 * DAY);
    store.writeSecurity("demo-91", "ovr", "p-91", now - 91 * DAY);

    runHubRetention(store, now);

    const rows = store.securityDb.prepare("SELECT match_id FROM security_log ORDER BY match_id").all() as Array<{
      match_id: string;
    }>;
    expect(rows.map((row) => row.match_id)).toEqual(["demo-89", "demo-90"]);
  });
});
