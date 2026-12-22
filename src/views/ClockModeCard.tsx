import { canControlClock } from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";

export function ClockModeCard() {
  const { theme, tab, clockMode, cardStyle, btnBase, dispatch, state } = useMatchUi();
  const clockAllowed = canControlClock(state.role);
  return (
    <>
        {tab === "music" && (<div style={cardStyle}>
          <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 4 }}>Klocka: räknar upp eller ner</div>
          <div style={{ fontSize: 12, color: theme.text.secondary, marginBottom: 8 }}>
            Välj som hallens tavla. Bytet ändrar bara visningen, inte speltiden. Händelsetider sparas alltid som speltid i perioden (räknar upp), som i OVR.
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {([
              { id: "down", label: "Räknar ner (20:00 → 00:00)" },
              { id: "up", label: "Räknar upp (00:00 → 20:00)" },
            ] as { id: "down" | "up"; label: string }[]).map((o) => {
              const active = clockMode === o.id;
              return (
                <button
                  key={o.id}
                  type="button"
                  disabled={!clockAllowed}
                  onClick={() => {
                    if (!clockAllowed) return;
                    dispatch({ type: "set_clock_mode", mode: o.id });
                  }}
                  style={{
                    ...btnBase,
                    fontSize: 14,
                    background: active ? theme.fill.primary : theme.bg.subtle,
                    color: active ? theme.text.onPrimary : theme.text.primary,
                  }}
                >
                  {o.label}
                </button>
              );
            })}
          </div>
        </div>)}
    </>
  );
}
