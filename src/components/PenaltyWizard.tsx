import { OFFENCES } from "../demoData";
import { PENALTY_MINUTES, TEAM_NAMES } from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";

export function PenaltyWizard() {
  const { theme, penTeam, setPenTeam, penPlayer, setPenPlayer, penMin, setPenMin, penOffence, setPenOffence, penTime, confirmPenalty, cardStyle, btnBase, rosterForPen } = useMatchUi();
  return (
    <>
            {penTeam && (
              <div style={{ ...cardStyle, border: "2px solid " + theme.text.warning }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 10,
                  }}
                >
                  <div style={{ fontSize: 18, fontWeight: 700 }}>
                    Utvisning — {TEAM_NAMES[penTeam]} ({penTime})
                  </div>
                  <button
                    type="button"
                    onClick={() => setPenTeam(null)}
                    style={{
                      minHeight: 40,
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

                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>
                  1. Spelare {penPlayer !== null ? "(vald: " + (penPlayer === 0 ? "Lagstraff" : "#" + penPlayer) + ")" : ""}:
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6, marginBottom: 12 }}>
                  <button
                    type="button"
                    onClick={() => setPenPlayer(0)}
                    style={{
                      ...btnBase,
                      minHeight: 48,
                      fontSize: 13,
                      background: penPlayer === 0 ? theme.fill.primary : theme.bg.subtle,
                      color: penPlayer === 0 ? theme.text.onPrimary : theme.text.primary,
                    }}
                  >
                    Lag
                  </button>
                  {rosterForPen.slice(0, 14).map((p) => {
                    const active = penPlayer === p.no;
                    return (
                      <button
                        key={p.no}
                        type="button"
                        onClick={() => setPenPlayer(p.no)}
                        style={{
                          ...btnBase,
                          minHeight: 48,
                          fontSize: 17,
                          background: active ? theme.fill.primary : theme.bg.subtle,
                          color: active ? theme.text.onPrimary : theme.text.primary,
                        }}
                      >
                        {p.no}
                      </button>
                    );
                  })}
                </div>

                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>2. Minuter:</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginBottom: 12 }}>
                  {PENALTY_MINUTES.map((m) => {
                    const active = penMin === m.min;
                    return (
                      <button
                        key={m.min}
                        type="button"
                        onClick={() => setPenMin(m.min)}
                        style={{
                          ...btnBase,
                          minHeight: 50,
                          fontSize: 14,
                          background: active ? theme.fill.primary : theme.bg.subtle,
                          color: active ? theme.text.onPrimary : theme.text.primary,
                        }}
                      >
                        {m.label}
                      </button>
                    );
                  })}
                </div>

                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>3. Förseelse:</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 12 }}>
                  {OFFENCES.map((off) => {
                    const active = penOffence === off;
                    return (
                      <button
                        key={off}
                        type="button"
                        onClick={() => setPenOffence(off)}
                        style={{
                          minHeight: 46,
                          padding: "6px 12px",
                          borderRadius: theme.radius.md,
                          border: "1px solid " + (active ? theme.text.primary : theme.border.default),
                          background: active ? theme.fill.primary : theme.bg.subtle,
                          color: active ? theme.text.onPrimary : theme.text.primary,
                          fontSize: 14,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        {off}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={penPlayer === null}
                  onClick={confirmPenalty}
                  style={{
                    ...btnBase,
                    width: "100%",
                    minHeight: 60,
                    fontSize: 17,
                    fontWeight: 700,
                    opacity: penPlayer === null ? 0.5 : 1,
                    background: theme.fill.primary,
                    color: theme.text.onPrimary,
                    border: "none",
                  }}
                >
                  {penPlayer === null
                    ? "Välj spelare ovan"
                    : "BEKRÄFTA UTVISNING (" + (penPlayer === 0 ? "Lag" : "#" + penPlayer) + ", " + penMin + " min " + penOffence + ")"}
                </button>
              </div>
            )}
    </>
  );
}
