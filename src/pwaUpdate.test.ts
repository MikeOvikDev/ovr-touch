import { describe, expect, it } from "vitest";
import { canApplyPwaUpdate, pwaUpdateHint } from "./pwaUpdate";

describe("PWA-uppdatering", () => {
  it("tillåter uppdatering när klockan är stoppad", () => {
    expect(canApplyPwaUpdate(false, "match")).toBe(true);
  });

  it("tillåter uppdatering när matchen är avslutad", () => {
    expect(canApplyPwaUpdate(true, "end")).toBe(true);
  });

  it("spärrar uppdatering medan matchklockan går", () => {
    expect(canApplyPwaUpdate(true, "match")).toBe(false);
    expect(pwaUpdateHint(true, "match")).toMatch(/Ny version finns/);
  });
});
