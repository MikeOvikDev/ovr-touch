import {
  TEAM_NAMES,
  type MatchEvent,
  type PeriodKey,
  type TeamKey,
} from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";

export function EndView() {
  const { theme, state, tab, numPeriods, phase, officials, approve, signed, bankidPending, patchState, signBankId, stats, eventLabel, cardStyle, btnBase } = useMatchUi();
  return (
    <>
        {tab === "match" && phase === "end" && (() => {
          const periodsShown: PeriodKey[] = (["P1", "P2", "P3", "OT"] as PeriodKey[]).filter((p) => (p !== "P3" || numPeriods === 3) && (p !== "OT" || state.events.some((e) => e.period === "OT" && e.type === "goal")));
          const goalsBy = (team: TeamKey, p: PeriodKey) => state.events.filter((e) => e.type === "goal" && e.team === team && e.period === p).length;
          const chrono = [...state.events].reverse();
          const section = (title: string, list: MatchEvent[]) =>
            list.length === 0 ? null : (
              <div style={{ marginTop: 10 }}>
                <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>{title}</div>
                {list.map((e) => (
                  <div key={e.id} style={{ fontSize: 13, padding: "4px 0", borderBottom: "1px solid " + theme.border.subtle }}>
                    {e.period} {e.timeStr} · {eventLabel(e)}
                  </div>
                ))}
              </div>
            );
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={cardStyle}>
                <div style={{ fontSize: 17, fontWeight: 700 }}>Matchprotokoll {signed ? "(låst)" : "(utkast)"}</div>
                <div style={{ fontSize: 28, fontWeight: 700, textAlign: "center", margin: "8px 0" }}>
                  {TEAM_NAMES.home} {stats.homeGoals} – {stats.awayGoals} {TEAM_NAMES.away}
                </div>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
                  <thead>
                    <tr>
                      <th style={{ textAlign: "left", padding: 4 }}>Lag</th>
                      {periodsShown.map((p) => (
                        <th key={p} style={{ padding: 4 }}>{p}</th>
                      ))}
                      <th style={{ padding: 4 }}>Skott</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(["home", "away"] as TeamKey[]).map((t) => (
                      <tr key={t}>
                        <td style={{ padding: 4 }}>{TEAM_NAMES[t]}</td>
                        {periodsShown.map((p) => (
                          <td key={p} style={{ padding: 4, textAlign: "center" }}>{goalsBy(t, p)}</td>
                        ))}
                        <td style={{ padding: 4, textAlign: "center" }}>
                          {t === "home" ? stats.homeShots : stats.awayShots}
                          <div style={{ fontSize: 11, color: theme.text.secondary }}>
                            {periodsShown.map((p) => p + " " + stats.shotsByPeriod[p][t]).join(" · ")}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {section("Mål", chrono.filter((e) => e.type === "goal"))}
                {section("Utvisningar", chrono.filter((e) => e.type === "penalty"))}
                {section("Timeouts", chrono.filter((e) => e.type === "timeout"))}
                {section("Målvaktsbyten", chrono.filter((e) => e.type === "goalie"))}
                <div style={{ fontSize: 12, color: theme.text.secondary, marginTop: 10 }}>
                  Funktionärer: {officials.join(", ")}
                </div>
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 8 }}>Godkännande</div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 10 }}>
                  {(["home", "away"] as TeamKey[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={signed}
                      onClick={() => patchState({ approve: { ...approve, [t]: !approve[t] } })}
                      style={{ ...btnBase, fontSize: 14, background: approve[t] ? theme.fill.successSubtle : theme.bg.subtle, color: approve[t] ? theme.text.success : theme.text.primary }}
                    >
                      {approve[t] ? "✓ Lagledare " + (t === "home" ? "Hemma" : "Borta") + " godkänt" : "Lagledare " + (t === "home" ? "Hemma" : "Borta") + " godkänner"}
                    </button>
                  ))}
                </div>
                {!signed && !bankidPending && (
                  <button
                    type="button"
                    disabled={!(approve.home && approve.away)}
                    onClick={signBankId}
                    style={{ ...btnBase, width: "100%", minHeight: 60, fontWeight: 700, background: theme.fill.primary, color: theme.text.onPrimary, border: "none", opacity: approve.home && approve.away ? 1 : 0.5 }}
                  >
                    Domare godkänner och signerar med BankID (demo)
                  </button>
                )}
                {bankidPending && (
                  <div style={{ padding: 14, borderRadius: theme.radius.lg, border: "2px dashed " + theme.border.strong, textAlign: "center" }}>
                    <div style={{ fontSize: 16, fontWeight: 700 }}>Öppna BankID… (simulerat)</div>
                    <div style={{ fontSize: 13, color: theme.text.secondary, marginTop: 4 }}>Väntar på domarens signering ⏳ Detta är en demo, ingen riktig BankID-förfrågan skickas.</div>
                  </div>
                )}
                {signed && (
                  <div style={{ fontSize: 15, fontWeight: 700, color: theme.text.success, textAlign: "center" }}>
                    Signerat {state.signedAt} (demo) – protokollet är låst
                  </div>
                )}
                {!signed && (
                  <button type="button" onClick={() => patchState({ phase: "match" })} style={{ ...btnBase, width: "100%", marginTop: 8, fontSize: 14 }}>
                    Tillbaka till matchen för att rätta
                  </button>
                )}
                <div style={{ fontSize: 12, color: theme.text.secondary, marginTop: 10 }}>
                  I verkligheten sker godkännande och signering i OVR/TSM enligt Svenska Ishockeyförbundets rutiner. Här är allt simulerat.
                </div>
              </div>
            </div>
          );
        })()}
    </>
  );
}
