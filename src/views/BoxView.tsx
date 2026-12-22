import {
  SIDE_LABELS,
  TEAM_NAMES,
  attackingTeam,
  formatClock,
  sideForRole,
  type TeamKey,
} from "../matchLogic";
import { isPenaltyExpiringSoon, penaltiesForBox } from "../roleUx";
import { useMatchUi } from "../state/MatchUiContext";

export function BoxView() {
  const { theme, state, tab, numPeriods, homeDefendsP1, otHomeDefends, stats, addShotOnSide, removeShotOnSide, shotsAgainstSide, patchState, cardStyle, btnBase, homeAccent, awayAccent } = useMatchUi();
  return (
    <>
        {tab === "box" && (() => {
          const side = sideForRole(state.role ?? "boxSekretariat") ?? "sekretariat";
          const attacker = attackingTeam(side, state.period, homeDefendsP1, numPeriods, otHomeDefends);
          const accent = attacker === "home" ? homeAccent : awayAccent;
          const sideShots = shotsAgainstSide(side);
          const periodShots = shotsAgainstSide(side, state.period);
          const matchOpen = (state.phase ?? "prep") === "match";
          const boxTeam = state.boxTeam === "home" || state.boxTeam === "away" ? state.boxTeam : null;
          const ownPenalties = penaltiesForBox(state.activePenalties, boxTeam);
          const expiring = ownPenalties.filter((pen) => isPenaltyExpiringSoon(pen.remainingSec));

          if (!boxTeam) {
            return (
              <div style={cardStyle}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary }}>UTVISNINGSBÅSANSVARIG</div>
                <div style={{ fontSize: 20, fontWeight: 700, margin: "4px 0 8px" }}>{SIDE_LABELS[side]}</div>
                <div style={{ fontSize: 15, lineHeight: 1.45, marginBottom: 12 }}>
                  Välj vilket lag ditt bås tar emot. Lagen byter sida mellan perioderna, men båset följer laget hela matchen.
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 10 }}>
                  {(["home", "away"] as TeamKey[]).map((team) => (
                    <button
                      key={team}
                      type="button"
                      onClick={() => patchState({ boxTeam: team })}
                      style={{
                        ...btnBase,
                        minHeight: 64,
                        fontSize: 18,
                        fontWeight: 700,
                        borderLeft: "6px solid " + (team === "home" ? homeAccent : awayAccent),
                      }}
                    >
                      Jag tar emot {TEAM_NAMES[team]}
                    </button>
                  ))}
                </div>
              </div>
            );
          }

          return (
            <div className="box-layout">
              <div style={cardStyle}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary }}>UTVISNINGSBÅSANSVARIG</div>
                <div style={{ fontSize: 20, fontWeight: 700, margin: "4px 0 8px" }}>{SIDE_LABELS[side]}</div>
                <div style={{ fontSize: 14, color: theme.text.secondary, marginBottom: 8 }}>
                  Båset tar emot {TEAM_NAMES[boxTeam]} hela matchen. Skotten räknas mot målet på vår sida, som byter försvarande lag mellan perioderna.
                </div>
                <button
                  type="button"
                  onClick={() => patchState({ boxTeam: null })}
                  style={{ ...btnBase, width: "100%", minHeight: 44, fontSize: 14, marginBottom: 10 }}
                >
                  Byt lag för båset
                </button>
                <div
                  style={{
                    padding: 12,
                    borderRadius: theme.radius.lg,
                    borderLeft: "8px solid " + accent,
                    background: theme.bg.subtle,
                    marginBottom: 10,
                  }}
                >
                  <div style={{ fontSize: 13, color: theme.text.secondary }}>Anfaller vårt mål just nu</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: accent }}>{TEAM_NAMES[attacker]}</div>
                </div>
                {!matchOpen && (
                  <div style={{ fontSize: 14, color: theme.text.secondary, marginBottom: 8 }}>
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
                <div style={{ fontSize: 14, color: theme.text.secondary, marginTop: 10 }}>
                  Skott mot vårt mål: {periodShots} i {state.period} · {sideShots} totalt
                </div>
                <div style={{ fontSize: 13, color: theme.text.secondary, marginTop: 6 }}>
                  Ett registrerat mål räknas redan som ett skott mot vårt mål.
                </div>
                <div style={{ fontSize: 14, marginTop: 6 }}>
                  Översatt: {TEAM_NAMES.home} {stats.homeShots} · {TEAM_NAMES.away} {stats.awayShots}
                </div>
              </div>

              <div style={cardStyle}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary, marginBottom: 8 }}>
                  UTVISNINGAR FÖR {TEAM_NAMES[boxTeam].toUpperCase()}
                </div>
                {expiring.length > 0 && (
                  <div
                    role="alert"
                    style={{
                      marginBottom: 10,
                      padding: 12,
                      borderRadius: theme.radius.lg,
                      border: "2px solid " + theme.text.danger,
                      background: theme.fill.dangerSubtle,
                      color: theme.text.danger,
                      fontSize: 16,
                      fontWeight: 800,
                    }}
                  >
                    {expiring.length === 1
                      ? "Utvisningen går ut om " + expiring[0]?.remainingSec + " s. Förbered spelaren."
                      : expiring.length + " utvisningar går ut inom 10 sekunder. Förbered spelarna."}
                  </div>
                )}
                {ownPenalties.length === 0 ? (
                  <div style={{ fontSize: 15, color: theme.text.secondary }}>Inga pågående utvisningar för vårt lag.</div>
                ) : (
                  ownPenalties.map((pen) => {
                    const soon = isPenaltyExpiringSoon(pen.remainingSec);
                    return (
                    <div
                      key={pen.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 8,
                        padding: "12px 10px",
                        marginBottom: 8,
                        borderRadius: theme.radius.md,
                        border: "2px solid " + (soon ? theme.text.danger : theme.border.strong),
                        background: soon ? theme.fill.dangerSubtle : theme.fill.warningSubtle,
                      }}
                    >
                      <div style={{ fontSize: 16, fontWeight: 700 }}>
                        {TEAM_NAMES[pen.team]} #{pen.playerNo === 0 ? "Lag" : pen.playerNo} · {pen.offence}
                        {soon ? " · går ut snart" : ""}
                      </div>
                      <div style={{ fontFamily: theme.font.mono, fontWeight: 800, fontSize: 20, color: soon ? theme.text.danger : theme.text.warning }}>
                        {formatClock(pen.remainingSec)}
                      </div>
                    </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })()}
    </>
  );
}
