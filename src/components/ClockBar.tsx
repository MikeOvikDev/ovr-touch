import {
  formatClock,
} from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";

export function ClockBar() {
  const { theme, state, clockRunning, dispSec, inMatch, clockBarBg, displayClockSec, manualClock, manualClockBanner } =
    useMatchUi();
  const shownSec = clockRunning ? displayClockSec : state.clockSec;
  return (
    <>
      {inMatch && (
        <div
          role="status"
          aria-live="polite"
          aria-label={
            (manualClock ? manualClockBanner + ", " : "") +
            (clockRunning ? "Klockan går" : "Klockan står") +
            ", " +
            state.period +
            " " +
            formatClock(dispSec(shownSec))
          }
          style={{
            position: "sticky",
            top: 0,
            zIndex: 30,
            marginLeft: "calc(-1 * max(12px, env(safe-area-inset-left)))",
            marginRight: "calc(-1 * max(12px, env(safe-area-inset-right)))",
            marginBottom: 12,
            paddingTop: "max(10px, env(safe-area-inset-top))",
            paddingBottom: 10,
            paddingLeft: "max(14px, env(safe-area-inset-left))",
            paddingRight: "max(14px, env(safe-area-inset-right))",
            background: clockBarBg,
            color: manualClock ? "#1a1400" : "#ffffff",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            boxSizing: "border-box",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
            <span
              aria-hidden="true"
              style={{
                width: 36,
                height: 36,
                borderRadius: 8,
                border: "2px solid " + (manualClock ? "#1a1400" : "#ffffff"),
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: 18,
                fontWeight: 700,
                flex: "0 0 auto",
              }}
            >
              {clockRunning ? "▶" : "■"}
            </span>
            <span style={{ fontSize: 22, fontWeight: 800, letterSpacing: "0.01em", lineHeight: 1.1 }}>
              {manualClock ? manualClockBanner : clockRunning ? "Klockan går" : "Klockan står"}
            </span>
          </div>
          <div style={{ textAlign: "right", flex: "0 0 auto" }}>
            <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: "0.04em" }}>{state.period}</div>
            <div style={{ fontSize: 28, fontWeight: 800, fontFamily: theme.font.mono, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>
              {formatClock(dispSec(shownSec))}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
