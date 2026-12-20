import { type ChangeEvent } from "react";
import { formatClock } from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";

export function ClockAdjustPanel() {
  const { theme, state, clockMode, periodLengthSec, dispSec, adjOpen, adjSec, adjText, adjErr, adjWasRunning, nudgeAdjust, onAdjText, closeAdjust, btnBase } = useMatchUi();
  return (
    <>
              {adjOpen && (
                <div
                  style={{
                    marginTop: 10,
                    padding: 12,
                    borderRadius: theme.radius.lg,
                    border: "2px solid " + theme.text.primary,
                    background: theme.bg.base,
                    display: "flex",
                    flexDirection: "column",
                    gap: 10,
                  }}
                >
                  <div style={{ fontSize: 16, fontWeight: 700 }}>Justera matchklockan</div>
                  <div style={{ fontSize: 12, color: theme.text.secondary }}>
                    Klockan är pausad medan du justerar.{adjWasRunning ? " Den startar igen efter Spara eller Avbryt." : ""} Utvisningarna följer med den nya tiden.
                  </div>
                  <div style={{ fontSize: 40, fontWeight: 700, fontFamily: theme.font.mono, fontVariantNumeric: "tabular-nums", textAlign: "center" }}>
                    {formatClock(dispSec(adjSec))}
                  </div>
                  <div style={{ fontSize: 12, color: theme.text.secondary, textAlign: "center" }}>
                    Nu {formatClock(dispSec(state.clockSec))} → ny tid {formatClock(dispSec(adjSec))} ({clockMode === "down" ? "räknar ner" : "räknar upp"})
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                    {[-10, -1, 1, 10].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => nudgeAdjust(d)}
                        style={{ ...btnBase, minHeight: 56, fontSize: 17, fontWeight: 700 }}
                      >
                        {(d > 0 ? "+" : "−") + Math.abs(d) + " s"}
                      </button>
                    ))}
                  </div>
                  <label style={{ fontSize: 13, color: theme.text.secondary }}>
                    Skriv tid (mm:ss, 00:00–{formatClock(periodLengthSec(state.period))})
                    <input
                      type="text"
                      inputMode="numeric"
                      value={adjText}
                      onChange={(e: ChangeEvent<HTMLInputElement>) => onAdjText(e.target.value)}
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        minHeight: 52,
                        marginTop: 4,
                        padding: "6px 10px",
                        borderRadius: theme.radius.md,
                        border: "1px solid " + (adjErr ? theme.text.danger : theme.border.strong),
                        background: theme.bg.base,
                        color: theme.text.primary,
                        fontSize: 20,
                        fontFamily: theme.font.mono,
                      }}
                    />
                  </label>
                  {adjErr && <div style={{ fontSize: 13, color: theme.text.danger }}>{adjErr}</div>}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                    <button type="button" onClick={() => closeAdjust(false)} style={{ ...btnBase }}>
                      Avbryt
                    </button>
                    <button
                      type="button"
                      disabled={!!adjErr}
                      onClick={() => closeAdjust(true)}
                      style={{ ...btnBase, background: theme.fill.primary, color: theme.text.onPrimary, border: "none", opacity: adjErr ? 0.5 : 1 }}
                    >
                      Spara
                    </button>
                  </div>
                </div>
              )}
    </>
  );
}
