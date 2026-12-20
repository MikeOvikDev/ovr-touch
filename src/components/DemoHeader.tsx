import { useMatchUi } from "../state/MatchUiContext";

export function DemoHeader() {
  const { theme, setTab, resetDemo } = useMatchUi();
  return (
    <>
        {/* Top Demo Header */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            padding: "4px 2px",
          }}
        >
          <div>
            <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: "-0.01em" }}>
              OVR Touch — Matchprotokoll
            </div>
            <div style={{ fontSize: 12, color: theme.text.secondary }}>
              DEMO · Fiktiva lag · Ingen koppling till SIF
            </div>
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => setTab("intro")}
              style={{
                minHeight: 44,
                padding: "6px 12px",
                borderRadius: theme.radius.md,
                border: "1px solid " + theme.border.default,
                background: theme.bg.subtle,
                color: theme.text.secondary,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Roller
            </button>
            <button
              type="button"
              onClick={resetDemo}
              style={{
                minHeight: 44,
                padding: "6px 12px",
                borderRadius: theme.radius.md,
                border: "1px solid " + theme.border.default,
                background: theme.bg.subtle,
                color: theme.text.secondary,
                fontSize: 13,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Nollställ demo
            </button>
          </div>
        </div>
    </>
  );
}
