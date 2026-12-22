import { type ChangeEvent } from "react";
import { TEAM_NAMES } from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";

export function GoalWizard() {
  const { theme, goalTeam, setGoalTeam, goalStep, setGoalStep, goalScorer, setGoalScorer, goalA1, setGoalA1, goalA2, setGoalA2, goalTime, setGoalTime, goalGs, setGoalGs, goalEng, setGoalEng, goalPlusLine, setGoalPlusLine, goalMinusLine, setGoalMinusLine, confirmGoal, cardStyle, btnBase, homeAccent, awayAccent, rosterForGoal } = useMatchUi();
  return (
    <>
            {goalTeam && (
              <div
                style={{
                  ...cardStyle,
                  border: "2px solid " + (goalTeam === "home" ? homeAccent : awayAccent),
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 10,
                  }}
                >
                  <div style={{ fontSize: 18, fontWeight: 700 }}>Mål — {TEAM_NAMES[goalTeam]}</div>
                  <button
                    type="button"
                    onClick={() => setGoalTeam(null)}
                    style={{
                      minHeight: 44,
                      padding: "4px 12px",
                      borderRadius: theme.radius.md,
                      border: "1px solid " + theme.border.default,
                      background: theme.bg.subtle,
                      color: theme.text.primary,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                  >
                    Avbryt
                  </button>
                </div>

                <div
                  style={{
                    fontSize: 13,
                    color: theme.text.secondary,
                    marginBottom: 10,
                    display: "flex",
                    flexWrap: "wrap",
                    gap: 10,
                  }}
                >
                  <span>Tid: <strong>{goalTime}</strong></span>
                  <span>Situat.: <strong>{goalGs}</strong></span>
                  <span>Mål: <strong>{goalScorer ? "#" + goalScorer : "—"}</strong></span>
                  <span>A1: <strong>{goalA1 ? "#" + goalA1 : "—"}</strong></span>
                  <span>A2: <strong>{goalA2 ? "#" + goalA2 : "—"}</strong></span>
                </div>

                {goalStep === "scorer" && (
                  <>
                    <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
                      1. Tryck målskyttens nummer:
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                      {rosterForGoal
                        .filter((p) => p.pos !== "MV")
                        .map((p) => (
                          <button
                            key={p.no}
                            type="button"
                            onClick={() => {
                              setGoalScorer(p.no);
                              setGoalStep("a1");
                            }}
                            style={{ ...btnBase, minHeight: 56, fontSize: 20, fontWeight: 700 }}
                          >
                            {p.no}
                          </button>
                        ))}
                    </div>
                  </>
                )}

                {goalStep === "a1" && (
                  <>
                    <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
                      2. Första assist (målskytt #{goalScorer}):
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setGoalA1(null);
                        setGoalA2(null);
                        setGoalStep("confirm");
                      }}
                      style={{ ...btnBase, width: "100%", marginBottom: 8, background: theme.fill.secondary }}
                    >
                      Ingen assist → gå till bekräfta
                    </button>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                      {rosterForGoal
                        .filter((p) => p.no !== goalScorer)
                        .map((p) => (
                          <button
                            key={p.no}
                            type="button"
                            onClick={() => {
                              setGoalA1(p.no);
                              setGoalStep("a2");
                            }}
                            style={{ ...btnBase, minHeight: 56, fontSize: 20, fontWeight: 700 }}
                          >
                            {p.no}
                          </button>
                        ))}
                    </div>
                  </>
                )}

                {goalStep === "a2" && (
                  <>
                    <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 8 }}>
                      3. Andra assist (mål #{goalScorer}, A1 #{goalA1}):
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setGoalA2(null);
                        setGoalStep("confirm");
                      }}
                      style={{ ...btnBase, width: "100%", marginBottom: 8, background: theme.fill.secondary }}
                    >
                      Ingen 2:a assist → gå till bekräfta
                    </button>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8 }}>
                      {rosterForGoal
                        .filter((p) => p.no !== goalScorer && p.no !== goalA1)
                        .map((p) => (
                          <button
                            key={p.no}
                            type="button"
                            onClick={() => {
                              setGoalA2(p.no);
                              setGoalStep("confirm");
                            }}
                            style={{ ...btnBase, minHeight: 56, fontSize: 20, fontWeight: 700 }}
                          >
                            {p.no}
                          </button>
                        ))}
                    </div>
                  </>
                )}

                {goalStep === "confirm" && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <div style={{ fontSize: 15, fontWeight: 700 }}>4. Kontrollera och bekräfta mål:</div>

                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                      <label style={{ fontSize: 13, color: theme.text.secondary }}>
                        Tid (auto från klockan)
                        <input
                          type="text"
                          value={goalTime}
                          onChange={(e: ChangeEvent<HTMLInputElement>) => setGoalTime(e.target.value)}
                          style={{
                            width: "100%",
                            boxSizing: "border-box",
                            minHeight: 46,
                            marginTop: 4,
                            padding: "6px 10px",
                            borderRadius: theme.radius.md,
                            border: "1px solid " + theme.border.strong,
                            background: theme.bg.base,
                            color: theme.text.primary,
                            fontSize: 16,
                            fontFamily: theme.font.mono,
                          }}
                        />
                      </label>
                      <div>
                        <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 4 }}>
                          Spelsituation (förslag)
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                          {["EQ", "PP1", "PP2", "SH1"].map((gs) => (
                            <button
                              key={gs}
                              type="button"
                              onClick={() => setGoalGs(gs)}
                              style={{
                                minHeight: 44,
                                padding: "4px 8px",
                                borderRadius: theme.radius.md,
                                border: "1px solid " + (goalGs === gs ? theme.text.primary : theme.border.default),
                                background: goalGs === gs ? theme.fill.primary : theme.bg.subtle,
                                color: goalGs === gs ? theme.text.onPrimary : theme.text.primary,
                                fontSize: 13,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              {gs}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 4 }}>
                        Plus-femma på isen (förslag från laguppställning):
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                        {[1, 2, 3, 4].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setGoalPlusLine(n)}
                            style={{
                              minHeight: 44,
                              borderRadius: theme.radius.md,
                              border: "1px solid " + (goalPlusLine === n ? theme.text.primary : theme.border.default),
                              background: goalPlusLine === n ? theme.fill.primary : theme.bg.subtle,
                              color: goalPlusLine === n ? theme.text.onPrimary : theme.text.primary,
                              fontSize: 14,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            Femma {n}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 4 }}>
                        Minus-femma (motståndare):
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6 }}>
                        {[1, 2, 3, 4].map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setGoalMinusLine(n)}
                            style={{
                              minHeight: 44,
                              borderRadius: theme.radius.md,
                              border: "1px solid " + (goalMinusLine === n ? theme.text.primary : theme.border.default),
                              background: goalMinusLine === n ? theme.fill.primary : theme.bg.subtle,
                              color: goalMinusLine === n ? theme.text.onPrimary : theme.text.primary,
                              fontSize: 14,
                              fontWeight: 700,
                              cursor: "pointer",
                            }}
                          >
                            Femma {n}
                          </button>
                        ))}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setGoalEng((v) => !v)}
                      style={{
                        minHeight: 44,
                        borderRadius: theme.radius.md,
                        border: "1px solid " + (goalEng ? theme.text.primary : theme.border.default),
                        background: goalEng ? theme.fill.accentSubtle : theme.bg.subtle,
                        color: theme.text.primary,
                        fontSize: 14,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      {goalEng ? "✓ Tom bur (ENG)" : "Tom bur (ENG)"}
                    </button>

                    <button
                      type="button"
                      onClick={confirmGoal}
                      style={{
                        ...btnBase,
                        minHeight: 62,
                        fontSize: 18,
                        fontWeight: 700,
                        background: theme.fill.primary,
                        color: theme.text.onPrimary,
                        border: "none",
                      }}
                    >
                      BEKRÄFTA MÅL (#{goalScorer}
                      {goalA1 ? ", A: #" + goalA1 : ""}
                      {goalA2 ? ", #" + goalA2 : ""})
                    </button>
                  </div>
                )}
              </div>
            )}
    </>
  );
}
