import { describe, expect, it } from "vitest";
import { makeClockEvent, shouldLogSparseTick } from "./clockLog";
import { ManualClockAdapter } from "./manualClockAdapter";
import {
  createAnchor,
  freezeAnchor,
  remainingFromAnchor,
  startAnchor,
  wholeRemainingSec,
} from "./monotonicClock";
import { SimulatedClockAdapter } from "./simulatedClockAdapter";
import { requestScreenWakeLock } from "./wakeLock";
import { clockMarkForKind, MANUAL_CLOCK_BANNER } from "./clockSource";

describe("driftkompenserad klocka", () => {
  it("räknar återstående tid från monoton stämpel, inte från antal intervall", () => {
    const anchor = createAnchor(100, 1_000, true);
    expect(remainingFromAnchor(anchor, 1_000)).toBe(100);
    expect(remainingFromAnchor(anchor, 3_500)).toBe(97.5);
    expect(wholeRemainingSec(anchor, 3_500)).toBe(97);
    expect(remainingFromAnchor(anchor, 1_000 + 100_000)).toBe(0);
  });

  it("fryser tiden när klockan stoppas och fortsätter från samma rest", () => {
    const running = createAnchor(50, 0, true);
    const frozen = freezeAnchor(running, 2_200);
    expect(frozen.running).toBe(false);
    expect(remainingFromAnchor(frozen, 9_000)).toBeCloseTo(47.8);
    const restarted = startAnchor(frozen, 9_000);
    expect(remainingFromAnchor(restarted, 10_000)).toBeCloseTo(46.8);
  });
});

describe("ClockSourceAdapter", () => {
  it("tar bara emot manuella starter och stopp", () => {
    let now = 0;
    const adapter = new ManualClockAdapter(120, () => now);
    const seen: string[] = [];
    adapter.subscribe((signal) => seen.push(signal.type));
    adapter.operatorStart();
    now = 2_000;
    expect(adapter.getSnapshot().remainingSec).toBe(118);
    adapter.operatorStop();
    expect(adapter.getSnapshot().running).toBe(false);
    expect(adapter.getSnapshot().signalPresent).toBe(false);
    expect(seen).toEqual(["running", "stopped"]);
    expect(clockMarkForKind("manual", false)).toBe("manuell");
    expect(MANUAL_CLOCK_BANNER).toBe("Klocksignal saknas – manuell tid");
  });

  it("simulerar tavlan lokalt och kan tappa signalen", () => {
    let now = 5_000;
    const adapter = new SimulatedClockAdapter(60, () => now);
    const seen: string[] = [];
    adapter.subscribe((signal) => seen.push(signal.type));
    adapter.simulateBoardStart();
    now = 8_000;
    expect(adapter.getSnapshot().remainingSec).toBe(57);
    adapter.simulateSignalLost();
    adapter.simulateBoardStop();
    expect(adapter.getSnapshot().running).toBe(true);
    expect(adapter.getSnapshot().signalPresent).toBe(false);
    adapter.simulateSignalRestored();
    expect(seen).toEqual(["running", "signal_lost", "signal_restored"]);
  });
});

describe("gles klocklogg", () => {
  it("loggar tick först när intervallet har gått", () => {
    expect(shouldLogSparseTick(null, 9, 10)).toBe(false);
    expect(shouldLogSparseTick(null, 10, 10)).toBe(true);
    expect(shouldLogSparseTick(10, 19, 10)).toBe(false);
    expect(shouldLogSparseTick(10, 20, 10)).toBe(true);
  });

  it("märker manuella klockhändelser", () => {
    const event = makeClockEvent({
      id: "ev_clock",
      period: "P1",
      timeStr: "00:10",
      kind: "start",
      remainingSec: 1190,
      clockMark: "manuell",
      synced: true,
    });
    expect(event.clockSource).toBe("manuell");
    expect(event.clockKind).toBe("start");
    expect(event.note).toBe("Klocka startad");
  });
});

describe("Screen Wake Lock", () => {
  it("använder Wake Lock när det finns och fallback när det saknas", async () => {
    const released: string[] = [];
    const withLock = await requestScreenWakeLock(
      {
        wakeLock: {
          request: async () => ({
            release: async () => {
              released.push("lock");
            },
          }),
        },
      },
      undefined
    );
    expect(withLock.method).toBe("wake-lock");
    await withLock.release();
    expect(released).toEqual(["lock"]);

    const none = await requestScreenWakeLock({}, undefined);
    expect(none.method).toBe("none");
  });
});
