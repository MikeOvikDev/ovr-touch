import {
  SIDE_LABELS,
  TEAM_NAMES,
  attackingTeam,
  defendingTeam,
  formatClock,
  sideForRole,
} from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";

export function BoxView() {
  const { theme, state, tab, numPeriods, homeDefendsP1, otHomeDefends, stats, addShotOnSide, removeShotOnSide, shotsAgainstSide, cardStyle, btnBase, homeAccent, awayAccent } = useMatchUi();
  return (
    <>
        {tab === "box" && (() => {
          const side = sideForRole(state.role ?? "boxSekretariat") ?? "sekretariat";
          const attacker = attackingTeam(side, state.period, homeDefendsP1, numPeriods, otHomeDefends);
          const defender = defendingTeam(side, state.period, homeDefendsP1, numPeriods, otHomeDefends);
          const accent = attacker === "home" ? homeAccent : awayAccent;
          const sideShots = shotsAgainstSide(side);
          const periodShots = shotsAgainstSide(side, state.period);
          const matchOpen = (state.phase ?? "prep") === "match";
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={cardStyle}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary }}>UTVISNINGSBÅSANSVARIG</div>
                <div style={{ fontSize: 20, fontWeight: 700, margin: "4px 0 8px" }}>{SIDE_LABELS[side]}</div>
                <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>
                  {state.period} · {TEAM_NAMES[defender]} försvarar målet på vår sida.
                </div>
                <div
                  style={{
                    padding: 12,
                    borderRadius: theme.radius.lg,
                    borderLeft: "8px solid " + accent,
                    background: theme.bg.subtle,
                    marginBottom: 10,
                  }}
                >
                  <div style={{ fontSize: 12, color: theme.text.secondary }}>Anfaller vårt mål just nu</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: accent }}>{TEAM_NAMES[attacker]}</div>
                </div>
                {!matchOpen && (
                  <div style={{ fontSize: 13, color: theme.text.secondary, marginBottom: 8 }}>
                    Skotträkningen öppnar när matchen har startats.
                  </div>
                )}
                <button
                  type="button"
                  disabled={!matchOpen}
                  onClick={() => addShotOnSide(side)}
                  style={{ ...btnBase, width: "100%", minHeight: 72, fontSize: 18, fontWeight: 700, marginBottom: 8, opacity: matchOpen ? 1 : 0.5 }}
                >
                  +1 skott mot målet på vår sida
                </button>
                <button
                  type="button"
                  disabled={!matchOpen}
                  onClick={() => removeShotOnSide(side)}
                  style={{ ...btnBase, width: "100%", minHeight: 52, fontSize: 15, opacity: matchOpen ? 1 : 0.5 }}
                >
                  −1 skott
                </button>
                <div style={{ fontSize: 13, color: theme.text.secondary, marginTop: 10 }}>
                  Skott mot vårt mål: {periodShots} i {state.period} · {sideShots} totalt
                </div>
                <div style={{ fontSize: 12, color: theme.text.secondary, marginTop: 6 }}>
                  Ett registrerat mål räknas redan som ett skott mot vårt mål.
                </div>
                <div style={{ fontSize: 13, marginTop: 6 }}>
                  Översatt: {TEAM_NAMES.home} {stats.homeShots} · {TEAM_NAMES.away} {stats.awayShots}
                </div>
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary, marginBottom: 8 }}>
                  PÅGÅENDE UTVISNINGAR
                </div>
                {state.activePenalties.length === 0 ? (
                  <div style={{ fontSize: 14, color: theme.text.secondary }}>Inga pågående utvisningar.</div>
                ) : (
                  state.activePenalties.map((pen) => (
                    <div key={pen.id} style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "8px 0", borderBottom: "1px solid " + theme.border.subtle }}>
                      <div style={{ fontSize: 14, fontWeight: 600 }}>
                        {TEAM_NAMES[pen.team]} #{pen.playerNo === 0 ? "Lag" : pen.playerNo} · {pen.offence}
                      </div>
                      <div style={{ fontFamily: theme.font.mono, fontWeight: 700 }}>{formatClock(pen.remainingSec)}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          );
        })()}
    </>
  );
}
