import { describe, expect, it } from "vitest";
import { isUuidV7, uuidv7 } from "./uuidv7";

describe("uuidv7", () => {
  it("skapar id med version 7 och RFC-variant", () => {
    const id = uuidv7(1_700_000_000_000);
    expect(isUuidV7(id)).toBe(true);
    expect(id[14]).toBe("7");
  });

  it("ger unika id även inom samma millisekund", () => {
    const ids = new Set(Array.from({ length: 50 }, () => uuidv7(1_700_000_000_123)));
    expect(ids.size).toBe(50);
  });

  it("är inte det gamla formatet med tidsstämpel och slump", () => {
    const id = uuidv7();
    expect(id.startsWith("ev_")).toBe(false);
    expect(id.includes("_")).toBe(false);
  });
});
