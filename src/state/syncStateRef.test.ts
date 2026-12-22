import { describe, expect, it } from "vitest";
import { makeInitialState } from "../demoData";
import { matchReducer } from "../reducer";
import { syncStateRef } from "./syncStateRef";

describe("syncStateRef", () => {
  it("gör det nya matchläget läsbart direkt, innan en ny rendering", () => {
    const ref = { current: makeInitialState() };
    const before = ref.current.clockSec;
    syncStateRef(ref, matchReducer, { type: "clock_tick" });
    expect(ref.current.clockSec).toBe(before - 1);
  });
});
