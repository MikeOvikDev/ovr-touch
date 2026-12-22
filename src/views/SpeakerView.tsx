import {
  TEAM_NAMES,
  formatClock,
} from "../matchLogic";
import { isSpeakerAcked, unreadSpeakerEvents } from "../roleUx";
import { deriveAnnouncements } from "../domain/announcements";
import { DEFAULT_SERIES_RULES } from "../domain/seriesRules";
import { matchEventsToPilotLog } from "../pilot/mapEvents";
import { useMatchUi } from "../state/MatchUiContext";

export function SpeakerView() {
  const { theme, state, tab, pause, formatSpeakerText, speakerEvents, cardStyle, btnBase, dispatch } = useMatchUi();
  const unread = unreadSpeakerEvents(speakerEvents, state.speakerAckedIds);
  const derived = deriveAnnouncements(matchEventsToPilotLog(state.events), DEFAULT_SERIES_RULES, {
    homeName: TEAM_NAMES.home,
    awayName: TEAM_NAMES.away,
    clockInput: state.clockInput ?? "simulated",
  });
  const derivedUnread = derived.unread.filter((item) => !(state.speakerAckedIds ?? []).includes(item.announcementKey));
  const current = unread[0];
  const ackedHistory = speakerEvents.filter((ev) => isSpeakerAcked(ev.id, state.speakerAckedIds));
  return (
    <>
        {/* SPEAKER TAB */}
        {tab === "speaker" && pause.active && (
          <div style={{ ...cardStyle, textAlign: "center" }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary }}>PERIODPAUS</div>
            <div style={{ fontSize: 36, fontWeight: 700, fontFamily: theme.font.mono, fontVariantNumeric: "tabular-nums" }}>Paus – {formatClock(pause.remaining)}</div>
          </div>
        )}

        {tab === "speaker" && (
          <div className="speaker-layout">
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={cardStyle}>
              <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary, marginBottom: 6 }}>
                NÄSTA UTROP FÖR SPEAKER
                {unread.length > 0 ? " · " + unread.length + " kvar att läsa" : ""}
              </div>
              <div style={{ fontSize: 28, fontWeight: 700, lineHeight: 1.3 }}>
                {derivedUnread[0]
                  ? derivedUnread[0].text
                  : current
                    ? formatSpeakerText(current)
                    : speakerEvents.length > 0
                      ? "Alla utrop är kvitterade. Väntar på nästa händelse."
                      : "Väntar på nästa mål eller utvisning. Ställning 0–0."}
              </div>
              {current && (
                <button
                  type="button"
                  onClick={() => dispatch({ type: "ack_speaker", eventId: current.id })}
                  style={{
                    ...btnBase,
                    width: "100%",
                    minHeight: 64,
                    marginTop: 14,
                    fontSize: 20,
                    fontWeight: 800,
                    background: theme.fill.primary,
                    color: theme.text.onPrimary,
                    border: "none",
                  }}
                >
                  Uppläst
                </button>
              )}
            </div>

            {unread.length > 1 && (
              <div style={cardStyle}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary, marginBottom: 8 }}>
                  KÖ MED OLÄSTA UTROP
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {unread.slice(1, 8).map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                        paddingBottom: 8,
                        borderBottom: "1px solid " + theme.border.subtle,
                      }}
                    >
                      <div style={{ fontSize: 16 }}>{formatSpeakerText(ev)}</div>
                      <button
                        type="button"
                        onClick={() => dispatch({ type: "ack_speaker", eventId: ev.id })}
                        style={{ ...btnBase, minHeight: 48, fontSize: 15 }}
                      >
                        Markera som uppläst
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {ackedHistory.length > 0 && (
              <div style={cardStyle}>
                <div style={{ fontSize: 13, fontWeight: 700, color: theme.text.secondary, marginBottom: 8 }}>
                  UPPLÄSTA UTROP
                </div>
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  {ackedHistory.slice(0, 8).map((ev) => (
                    <div
                      key={ev.id}
                      style={{
                        fontSize: 15,
                        paddingBottom: 8,
                        borderBottom: "1px solid " + theme.border.subtle,
                        color: theme.text.secondary,
                      }}
                    >
                      Uppläst · {formatSpeakerText(ev)}
                    </div>
                  ))}
                </div>
              </div>
            )}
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
          </div>
        )}
    </>
  );
}
