import {
  SLOT_LABELS,
} from "../demoData";
import {
  TEAM_NAMES,
  type TeamKey,
} from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";

export function LineupView() {
  const { theme, tab, lineupTeam, setLineupTeam, selectedRosterNo, setSelectedRosterNo, assignToGoalieSlot, assignToLineSlot, toggleLockLineup, cardStyle, btnBase, currentLineupRoster, currentLineup, currentLocked } = useMatchUi();
  return (
    <>
        {/* LINEUP TAB */}
        {tab === "lineup" && (
          <div style={cardStyle}>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginBottom: 12 }}>
              {(["home", "away"] as TeamKey[]).map((t) => {
                const active = lineupTeam === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setLineupTeam(t);
                      setSelectedRosterNo(null);
                    }}
                    style={{
                      ...btnBase,
                      minHeight: 52,
                      background: active ? theme.fill.primary : theme.bg.subtle,
                      color: active ? theme.text.onPrimary : theme.text.primary,
                    }}
                  >
                    {TEAM_NAMES[t]}
                  </button>
                );
              })}
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                gap: 8,
                marginBottom: 12,
                flexWrap: "wrap",
              }}
            >
              <div style={{ fontSize: 13, color: theme.text.secondary }}>
                {currentLocked
                  ? "Uppställningen är låst. Lås upp för att ändra femmor."
                  : selectedRosterNo !== null
                    ? "Vald spelare: #" + selectedRosterNo + " — tryck på en plats nedan."
                    : "Tryck på en spelare i truppen, sedan på en plats i femman."}
              </div>
              <button
                type="button"
                onClick={toggleLockLineup}
                style={{
                  minHeight: 46,
                  padding: "6px 14px",
                  borderRadius: theme.radius.md,
                  border: "1px solid " + (currentLocked ? theme.text.success : theme.text.primary),
                  background: currentLocked ? theme.fill.successSubtle : theme.fill.primary,
                  color: currentLocked ? theme.text.success : theme.text.onPrimary,
                  fontSize: 14,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                {currentLocked ? "Låst ✓ (Lås upp)" : "Lås uppställning"}
              </button>
            </div>

            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Trupp (nummer & position)</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 14 }}>
              {currentLineupRoster.map((p) => {
                const selected = selectedRosterNo === p.no;
                return (
                  <button
                    key={p.no}
                    type="button"
                    disabled={currentLocked}
                    onClick={() => setSelectedRosterNo(selected ? null : p.no)}
                    style={{
                      minHeight: 48,
                      minWidth: 58,
                      padding: "4px 8px",
                      borderRadius: theme.radius.md,
                      border: "2px solid " + (selected ? theme.text.primary : theme.border.default),
                      background: selected ? theme.fill.primary : theme.bg.subtle,
                      color: selected ? theme.text.onPrimary : theme.text.primary,
                      fontSize: 14,
                      fontWeight: 700,
                      cursor: currentLocked ? "default" : "pointer",
                      opacity: currentLocked ? 0.65 : 1,
                    }}
                  >
                    #{p.no} <span style={{ fontSize: 11, fontWeight: 500 }}>{p.pos}</span>
                  </button>
                );
              })}
            </div>

            <div style={{ marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 6 }}>Startande målvakt</div>
              <button
                type="button"
                disabled={currentLocked}
                onClick={assignToGoalieSlot}
                style={{
                  ...btnBase,
                  minHeight: 52,
                  width: "100%",
                  borderStyle: selectedRosterNo !== null && !currentLocked ? "dashed" : "solid",
                }}
              >
                MV: {currentLineup.goalie ? "#" + currentLineup.goalie : "Tom plats"}
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {currentLineup.lines.map((row, lineIdx) => (
                <div key={lineIdx}>
                  <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>
                    Femma {lineIdx + 1}
                  </div>
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 6 }}>
                    {row.map((cell, slotIdx) => (
                      <button
                        key={slotIdx}
                        type="button"
                        disabled={currentLocked}
                        onClick={() => assignToLineSlot(lineIdx, slotIdx)}
                        style={{
                          minHeight: 54,
                          borderRadius: theme.radius.md,
                          border:
                            selectedRosterNo !== null && !currentLocked
                              ? "2px dashed " + theme.text.primary
                              : "1px solid " + theme.border.default,
                          background: theme.bg.subtle,
                          color: theme.text.primary,
                          fontSize: 14,
                          fontWeight: 700,
                          cursor: currentLocked ? "default" : "pointer",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: 4,
                        }}
                      >
                        <span style={{ fontSize: 10, color: theme.text.secondary }}>
                          {SLOT_LABELS[slotIdx]}
                        </span>
                        <span>{cell !== null ? "#" + cell : "—"}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
    </>
  );
}
