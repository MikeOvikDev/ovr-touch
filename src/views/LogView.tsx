import { type ChangeEvent } from "react";
import {
  TEAM_NAMES,
  canControlClock,
} from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";

export function LogView() {
  const { theme, state, tab, editingId, setEditingId, editTime, setEditTime, editPlayer, setEditPlayer, editA1, setEditA1, editA2, setEditA2, editOffence, setEditOffence, eventLabel, resolvedShotTeam, startEditEvent, saveEditEvent, deleteEvent, cardStyle } = useMatchUi();
  return (
    <>
        {/* LOG TAB */}
        {tab === "log" && (
          <div style={cardStyle}>
            <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 10 }}>
              Händelselogg ({state.events.length})
            </div>
            {!canControlClock(state.role) && state.events.some((event) => event.type === "clock") && (
              <div style={{ fontSize: 13, color: theme.text.warning, marginBottom: 10 }}>
                {!state.role
                  ? "Välj roll först för att korrigera klockan."
                  : "Den här rollen får inte korrigera klockan."}
              </div>
            )}
            {state.events.length === 0 ? (
              <div style={{ fontSize: 14, color: theme.text.secondary }}>
                Inga händelser registrerade ännu. Gå till fliken Match för att lägga till mål, utvisningar eller skott.
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                {state.events.map((ev) => {
                  const isEditing = editingId === ev.id;
                  return (
                    <div
                      key={ev.id}
                      style={{
                        padding: 12,
                        borderRadius: theme.radius.lg,
                        background: theme.bg.subtle,
                        border: "1px solid " + theme.border.default,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          marginBottom: 4,
                        }}
                      >
                        <div style={{ fontSize: 13, fontWeight: 700, fontFamily: theme.font.mono }}>
                          {ev.period} · {ev.timeStr} · {TEAM_NAMES[ev.type === "shot" ? resolvedShotTeam(ev) : ev.team]}
                        </div>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 600,
                            color: ev.synced ? theme.text.success : theme.text.warning,
                          }}
                        >
                          {ev.synced ? "Synkad (demo)" : "I offline-kö"}
                        </span>
                      </div>

                      {!isEditing ? (
                        <>
                          <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>
                            {eventLabel(ev)}
                          </div>
                          {ev.type === "goal" && (
                            <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 8 }}>
                              +/-: Femma {ev.plusLine ?? 1} (+) mot Femma {ev.minusLine ?? 1} (−)
                            </div>
                          )}
                          <div style={{ display: "flex", gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => startEditEvent(ev)}
                              style={{
                                minHeight: 42,
                                padding: "4px 12px",
                                borderRadius: theme.radius.md,
                                border: "1px solid " + theme.border.strong,
                                background: theme.bg.elevated,
                                color: theme.text.primary,
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              Ändra
                            </button>
                            <button
                              type="button"
                              disabled={ev.type === "clock" && !canControlClock(state.role)}
                              onClick={() => deleteEvent(ev.id)}
                              style={{
                                minHeight: 42,
                                padding: "4px 12px",
                                borderRadius: theme.radius.md,
                                border: "1px solid " + theme.border.default,
                                background: theme.bg.elevated,
                                color: theme.text.danger,
                                fontSize: 13,
                                fontWeight: 600,
                                cursor: ev.type === "clock" && !canControlClock(state.role) ? "not-allowed" : "pointer",
                                opacity: ev.type === "clock" && !canControlClock(state.role) ? 0.45 : 1,
                              }}
                            >
                              Ta bort
                            </button>
                          </div>
                        </>
                      ) : (
                        <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 6 }}>
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                            <label style={{ fontSize: 12 }}>
                              Tid
                              <input
                                type="text"
                                value={editTime}
                                onChange={(e: ChangeEvent<HTMLInputElement>) => setEditTime(e.target.value)}
                                style={{
                                  width: "100%",
                                  boxSizing: "border-box",
                                  minHeight: 40,
                                  padding: "4px 8px",
                                  borderRadius: theme.radius.sm,
                                  border: "1px solid " + theme.border.strong,
                                  background: theme.bg.base,
                                  color: theme.text.primary,
                                }}
                              />
                            </label>
                            {(ev.type === "goal" || ev.type === "penalty" || ev.type === "goalie") && (
                              <label style={{ fontSize: 12 }}>
                                Spelarnr
                                <input
                                  type="number"
                                  value={editPlayer}
                                  onChange={(e: ChangeEvent<HTMLInputElement>) => setEditPlayer(e.target.value)}
                                  style={{
                                    width: "100%",
                                    boxSizing: "border-box",
                                    minHeight: 40,
                                    padding: "4px 8px",
                                    borderRadius: theme.radius.sm,
                                    border: "1px solid " + theme.border.strong,
                                    background: theme.bg.base,
                                    color: theme.text.primary,
                                  }}
                                />
                              </label>
                            )}
                          </div>
                          {ev.type === "goal" && (
                            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                              <label style={{ fontSize: 12 }}>
                                Assist 1
                                <input
                                  type="number"
                                  value={editA1}
                                  onChange={(e: ChangeEvent<HTMLInputElement>) => setEditA1(e.target.value)}
                                  style={{
                                    width: "100%",
                                    boxSizing: "border-box",
                                    minHeight: 40,
                                    padding: "4px 8px",
                                    borderRadius: theme.radius.sm,
                                    border: "1px solid " + theme.border.strong,
                                    background: theme.bg.base,
                                    color: theme.text.primary,
                                  }}
                                />
                              </label>
                              <label style={{ fontSize: 12 }}>
                                Assist 2
                                <input
                                  type="number"
                                  value={editA2}
                                  onChange={(e: ChangeEvent<HTMLInputElement>) => setEditA2(e.target.value)}
                                  style={{
                                    width: "100%",
                                    boxSizing: "border-box",
                                    minHeight: 40,
                                    padding: "4px 8px",
                                    borderRadius: theme.radius.sm,
                                    border: "1px solid " + theme.border.strong,
                                    background: theme.bg.base,
                                    color: theme.text.primary,
                                  }}
                                />
                              </label>
                            </div>
                          )}
                          {ev.type === "penalty" && (
                            <label style={{ fontSize: 12 }}>
                              Förseelse
                              <input
                                type="text"
                                value={editOffence}
                                onChange={(e: ChangeEvent<HTMLInputElement>) => setEditOffence(e.target.value)}
                                style={{
                                  width: "100%",
                                  boxSizing: "border-box",
                                  minHeight: 40,
                                  padding: "4px 8px",
                                  borderRadius: theme.radius.sm,
                                  border: "1px solid " + theme.border.strong,
                                  background: theme.bg.base,
                                  color: theme.text.primary,
                                }}
                              />
                            </label>
                          )}
                          <div style={{ display: "flex", gap: 8 }}>
                            <button
                              type="button"
                              onClick={() => saveEditEvent(ev.id)}
                              style={{
                                minHeight: 44,
                                padding: "6px 14px",
                                borderRadius: theme.radius.md,
                                border: "none",
                                background: theme.fill.primary,
                                color: theme.text.onPrimary,
                                fontWeight: 700,
                                cursor: "pointer",
                              }}
                            >
                              Spara
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              style={{
                                minHeight: 44,
                                padding: "6px 14px",
                                borderRadius: theme.radius.md,
                                border: "1px solid " + theme.border.default,
                                background: theme.bg.elevated,
                                color: theme.text.primary,
                                fontWeight: 600,
                                cursor: "pointer",
                              }}
                            >
                              Avbryt
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
    </>
  );
}
