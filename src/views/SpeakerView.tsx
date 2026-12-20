import {
  TEAM_NAMES,
  formatClock,
} from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";

export function SpeakerView() {
  const { theme, state, tab, pause, formatSpeakerText, speakerEvents, cardStyle } = useMatchUi();
  return (
    <>
        {/* SPEAKER TAB */}
        {tab === "speaker" && pause.active && (
          <div style={{ ...cardStyle, textAlign: "center" }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: theme.text.secondary }}>PERIODPAUS</div>
            <div style={{ fontSize: 36, fontWeight: 700, fontFamily: theme.font.mono, fontVariantNumeric: "tabular-nums" }}>Paus – {formatClock(pause.remaining)}</div>
          </div>
        )}

        {tab === "speaker" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={cardStyle}>
              <div style={{ fontSize: 12, fontWeight: 700, color: theme.text.secondary, marginBottom: 6 }}>
                SENASTE UTROP FÖR SPEAKER
              </div>
              <div style={{ fontSize: 24, fontWeight: 700, lineHeight: 1.3 }}>
                {speakerEvents.length > 0
                  ? formatSpeakerText(speakerEvents[0])
                  : "Väntar på nästa mål eller utvisning. Ställning 0–0."}
              </div>
            </div>

            <div style={cardStyle}>
              <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary, marginBottom: 8 }}>
                PÅGÅENDE UTVISNINGAR (KVAR PÅ KLOCKAN)
              </div>
              {state.activePenalties.length === 0 ? (
                <div style={{ fontSize: 15, color: theme.text.secondary }}>
                  Spel 5 mot 5 — inga pågående utvisningar.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {state.activePenalties.map((pen) => (
                    <div
                      key={pen.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        padding: "10px 12px",
                        borderRadius: theme.radius.lg,
                        background: theme.fill.warningSubtle,
                        border: "1px solid " + theme.border.strong,
                      }}
                    >
                      <div style={{ fontSize: 16, fontWeight: 700 }}>
                        {TEAM_NAMES[pen.team]} #{pen.playerNo === 0 ? "Lag" : pen.playerNo} · {pen.offence}
                      </div>
                      <div
                        style={{
                          fontSize: 22,
                          fontWeight: 700,
                          fontFamily: theme.font.mono,
                          fontVariantNumeric: "tabular-nums",
                          minWidth: "5.4ch",
                          textAlign: "right",
                          color: theme.text.warning,
                        }}
                      >
                        {formatClock(pen.remainingSec)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {speakerEvents.length > 1 && (
              <div style={cardStyle}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary, marginBottom: 8 }}>
                  TIDIGARE UTROP
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {speakerEvents.slice(1, 8).map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        fontSize: 15,
                        paddingBottom: 8,
                        borderBottom: "1px solid " + theme.border.subtle,
                      }}
                    >
                      {formatSpeakerText(ev)}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
    </>
  );
}
