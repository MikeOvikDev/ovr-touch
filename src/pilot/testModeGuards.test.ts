import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { containsContactDetail } from "./contactGuard";
import { assertClientDemoMode } from "./liveMode";
import { RULES_UNVERIFIED_NOTICE, markRuleReference } from "./rulesNotice";

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(path));
    else if (path.endsWith(".tsx")) out.push(path);
  }
  return out;
}

describe("testlägets spärrar", () => {
  it("P4 klienten vägrar live-läge", () => {
    expect(() => assertClientDemoMode("demo")).not.toThrow();
    expect(() => assertClientDemoMode("live")).toThrow(/hårdvarubunden/);
  });

  it("V12 regelhänvisningar i gränssnittet märks overifierade", () => {
    expect(RULES_UNVERIFIED_NOTICE.includes("overifierade")).toBe(true);
    expect(markRuleReference("Regel 16.2")).toContain("overifierad");
    const app = readFileSync("src/pilot/HubTestApp.tsx", "utf8");
    expect(app.includes("RULES_UNVERIFIED_NOTICE")).toBe(true);
    expect(app.includes("(overifierad)")).toBe(true);
    for (const file of walk("src")) {
      const text = readFileSync(file, "utf8");
      const refs = text.match(/Regel\s+\d+(?:\.\d+)?/g) ?? [];
      for (const ref of refs) {
        expect(text.includes("overifierad"), file + " visar " + ref + " utan overifierad").toBe(true);
      }
    }
  });

  it("tar inte emot e-post eller telefonnummer", () => {
    expect(containsContactDetail("Hemmalaget")).toBe(false);
    expect(containsContactDetail("domare@example.com")).toBe(true);
    expect(containsContactDetail("070-123 45 67")).toBe(true);
  });
});
