import { describe, expect, it } from "vitest";
import { canApplyPwaUpdate, pwaUpdateHint } from "./pwaUpdate";

describe("PWA-uppdatering", () => {
  it("tillåter uppdatering i prep innan matchen startat", () => {
    expect(canApplyPwaUpdate("prep")).toBe(true);
    expect(canApplyPwaUpdate(undefined)).toBe(true);
  });

  it("tillåter uppdatering när matchen är avslutad", () => {
    expect(canApplyPwaUpdate("end")).toBe(true);
  });

  it("spärrar uppdatering vid timeout mitt i en match", () => {
    // Timeout stoppar klockan men fasen är fortfarande match.
    expect(canApplyPwaUpdate("match")).toBe(false);
    expect(pwaUpdateHint("match")).toMatch(/Ny version finns/);
  });

  it("spärrar uppdatering vid periodpaus mitt i en match", () => {
    // Periodpaus sker med stoppad klocka medan fasen fortfarande är match.
    expect(canApplyPwaUpdate("match")).toBe(false);
  });
});
