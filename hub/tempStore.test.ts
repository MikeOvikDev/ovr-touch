import { mkdtempSync, readdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { HubStore } from "./store.ts";

function listFiles(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else out.push(full);
    }
  };
  walk(root);
  return out;
}

function pragmaTempStore(db: { prepare: (sql: string) => { get: () => unknown } }): number {
  const row = db.prepare("PRAGMA temp_store").get() as { temp_store: number };
  return row.temp_store;
}

describe("M1 temp_store och temporära filer", () => {
  it("sätter temp_store=MEMORY och lämnar inga tempfiler utanför datakatalogen", () => {
    const dataDir = mkdtempSync(join(tmpdir(), "ovr-temp-"));
    const sqliteTmp = mkdtempSync(join(tmpdir(), "ovr-sqlite-tmp-"));
    const previousTmp = process.env.TMPDIR;
    const previousSqliteTmp = process.env.SQLITE_TMPDIR;
    process.env.TMPDIR = sqliteTmp;
    process.env.SQLITE_TMPDIR = sqliteTmp;
    const beforeRoot = new Set(readdirSync(tmpdir()));
    const store = new HubStore(dataDir);
    expect(pragmaTempStore(store.securityDb)).toBe(2);

    store.createMatch(
      {
        matchId: "demo-temp",
        dataMode: "demo",
        homeName: "Hemmalaget",
        awayName: "Bortalaget",
        rulesVersion: "SIF-2025-2026-r1",
      },
      "2026-12-22T10:00:00.000Z"
    );
    const matchDb = store.openMatchDb("demo-temp");
    expect(pragmaTempStore(matchDb)).toBe(2);
    matchDb.exec("CREATE TABLE sort_probe (v INTEGER);");
    const insert = matchDb.prepare("INSERT INTO sort_probe (v) VALUES (?)");
    for (let i = 0; i < 4000; i++) insert.run(4000 - i);
    matchDb.prepare("SELECT v FROM sort_probe ORDER BY v").all();
    matchDb.exec("VACUUM;");
    matchDb.close();

    const purgeDb = store.openMatchDb("demo-temp");
    expect(pragmaTempStore(purgeDb)).toBe(2);
    purgeDb.close();

    expect(listFiles(sqliteTmp)).toEqual([]);
    const afterRoot = readdirSync(tmpdir());
    const leaked = afterRoot.filter((name) => {
      if (beforeRoot.has(name)) return false;
      const full = join(tmpdir(), name);
      return relative(dataDir, full).startsWith("..") && relative(sqliteTmp, full).startsWith("..");
    });
    expect(leaked).toEqual([]);
    process.env.TMPDIR = previousTmp;
    process.env.SQLITE_TMPDIR = previousSqliteTmp;
  });
});
