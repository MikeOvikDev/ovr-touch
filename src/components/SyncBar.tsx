import { useMatchUi } from "../state/MatchUiContext";

export function SyncBar() {
  const { theme, state, stats, syncDemoToSif, cardStyle, btnBase, dispatch } = useMatchUi();
  return (
    <>
        {/* DEMO SYNC BAR */}
        <div style={cardStyle}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              gap: 8,
              marginBottom: 8,
              flexWrap: "wrap",
            }}
          >
            <div>
              <div style={{ fontSize: 13, fontWeight: 700 }}>
                Förbundssynk (DEMO — ingen riktig sändning)
              </div>
              <div style={{ fontSize: 12, color: theme.text.secondary }}>
                {state.lastSyncText} · Kö: {stats.unsyncedCount} händelser
              </div>
            </div>
            <button
              type="button"
              onClick={() => dispatch({ type: "toggle_offline" })}
              style={{
                minHeight: 44,
                padding: "4px 10px",
                borderRadius: theme.radius.md,
                border: "1px solid " + (state.offlineSim ? theme.text.warning : theme.border.default),
                background: state.offlineSim ? theme.fill.warningSubtle : theme.bg.subtle,
                color: state.offlineSim ? theme.text.warning : theme.text.secondary,
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {state.offlineSim ? "Offline-simulering: PÅ" : "Simulera offline"}
            </button>
          </div>
          <button
            type="button"
            onClick={syncDemoToSif}
            style={{
              ...btnBase,
              width: "100%",
              minHeight: 54,
              background: theme.fill.secondary,
              fontSize: 15,
            }}
          >
            Skicka till förbundet (demo)
          </button>
        </div>
    </>
  );
}
