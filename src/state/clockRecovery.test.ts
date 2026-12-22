import { describe, expect, it } from "vitest";
import { makeInitialState } from "../demoData";
import { deriveClockRunningFromLog, type MatchEvent } from "../matchLogic";
import { stateAfterResetThenChooseRole } from "./clockRecovery";

const startEvent: MatchEvent = {
  id: "ev_start",
  type: "clock",
  team: "home",
  period: "P1",
  timeStr: "00:00",
  clockKind: "start",
  fromSec: 1200,
  toSec: 1200,
  synced: true,
};

const recoveryEvent: MatchEvent = {
  id: "ev_recovery",
  type: "clock",
  team: "home",
  period: "P1",
  timeStr: "00:00",
  clockKind: "stop",
  fromSec: 1200,
  toSec: 1200,
  reason: "recovery",
  synced: true,
};

describe("återställningsstopp efter demonollställning", () => {
  it("loggar ingen händelse med reason recovery när tidtagare väljs efter nollställning", () => {
    const loaded = { ...makeInitialState(), role: null, events: [startEvent] };
    expect(deriveClockRunningFromLog(loaded.events)).toBe(true);

    const after = stateAfterResetThenChooseRole(loaded, "tidtagare", recoveryEvent);

    expect(after.gate.pending).toBe(false);
    expect(after.gate.warning).toBeNull();
    expect(after.state.role).toBe("tidtagare");
    expect(after.state.events.some((event) => event.reason === "recovery")).toBe(false);
  });
});
