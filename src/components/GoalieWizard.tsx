import { AWAY_ROSTER, HOME_ROSTER } from "../demoData";
import { useMatchUi } from "../state/MatchUiContext";

export function GoalieWizard() {
  const { theme, state, elapsedTimeStr, mvTeam, setMvTeam, changeGoalie, goalieLabel, cardStyle, btnBase, homeAccent, awayAccent } = useMatchUi();
  return (
    <>
            {mvTeam && (
              <div style={{ ...cardStyle, border: "2px solid " + (mvTeam === "home" ? homeAccent : awayAccent) }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, gap: 8 }}>
                  <div style={{ fontSize: 18, fontWeight: 700 }}>
                    MV-byte {mvTeam === "home" ? "Hemma" : "Borta"} · nu {goalieLabel(mvTeam === "home" ? state.homeGoalie : state.awayGoalie)}
                  </div>
                  <button type="button" onClick={() => setMvTeam(null)} style={{ ...btnBase, minHeight: 44, fontSize: 14 }}>
                    Avbryt
                  </button>
                </div>
                <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>
                  Tid: {elapsedTimeStr(state.period, state.clockSec)} (speltid). Välj målvakten som går in.
                </div>
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 6 }}>Målvakter</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 10 }}>
                  {(mvTeam === "home" ? HOME_ROSTER : AWAY_ROSTER).filter((p) => p.pos === "MV").map((p) => (
                    <button key={p.no} type="button" onClick={() => changeGoalie(mvTeam, p.no)} style={{ ...btnBase, minHeight: 60, fontSize: 20, fontWeight: 700 }}>
                      #{p.no}
                    </button>
                  ))}
                  <button type="button" onClick={() => changeGoalie(mvTeam, 0)} style={{ ...btnBase, minHeight: 60, fontSize: 15, fontWeight: 700 }}>
                    Tom kasse
                  </button>
                </div>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6, color: theme.text.secondary }}>Annan spelare (reserv)</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
                  {(mvTeam === "home" ? HOME_ROSTER : AWAY_ROSTER).filter((p) => p.pos !== "MV").map((p) => (
                    <button key={p.no} type="button" onClick={() => changeGoalie(mvTeam, p.no)} style={{ ...btnBase, minHeight: 56, fontSize: 16 }}>
                      {p.no}
                    </button>
                  ))}
                </div>
              </div>
            )}
    </>
  );
}
