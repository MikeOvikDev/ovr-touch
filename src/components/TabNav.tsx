import { visibleTabs } from "../storage";
import { useMatchUi } from "../state/MatchUiContext";

export function TabNav() {
  const { theme, state, tab, setTab, phase } = useMatchUi();
  return (
    <>
        {/* Navigation Tabs */}
        {tab !== "intro" && (
        <>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(" + visibleTabs(state.role).length + ", 1fr)", gap: 4 }}>
          {visibleTabs(state.role).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                style={{
                  minHeight: 52,
                  borderRadius: theme.radius.lg,
                  border: active
                    ? "2px solid " + theme.text.primary
                    : "1px solid " + theme.border.default,
                  background: active ? theme.fill.primary : theme.bg.elevated,
                  color: active ? theme.text.onPrimary : theme.text.primary,
                  fontSize: 14,
                  fontWeight: 600,
                  cursor: "pointer",
                  padding: "6px 4px",
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 6 }}>
          {([
            { id: "prep", label: "1. Förberedelser" },
            { id: "match", label: "2. Match" },
            { id: "end", label: "3. Avslut" },
          ] as { id: "prep" | "match" | "end"; label: string }[]).map((st) => {
            const active = phase === st.id;
            return (
              <div
                key={st.id}
                style={{
                  textAlign: "center",
                  padding: "6px 4px",
                  borderRadius: theme.radius.md,
                  fontSize: 13,
                  fontWeight: active ? 700 : 500,
                  border: "1px solid " + (active ? theme.text.primary : theme.border.default),
                  color: active ? theme.text.primary : theme.text.secondary,
                }}
              >
                {st.label}
              </div>
            );
          })}
        </div>
        </>
        )}
    </>
  );
}
