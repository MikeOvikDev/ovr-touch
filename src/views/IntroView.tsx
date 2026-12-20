import {
  ROLES,
} from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";

export function IntroView() {
  const { theme, tab, chooseRole, cardStyle, btnBase } = useMatchUi();
  return (
    <>
        {tab === "intro" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={cardStyle}>
              <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 6 }}>Kom igång</div>
              <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.45 }}>
                Välj din roll vid matchen. Då öppnas rätt vy. Du kan byta roll när som helst via Roller högst upp.
              </div>
            </div>
            {ROLES.map((role) => (
              <div key={role.id} style={cardStyle}>
                <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>{role.title}</div>
                <div style={{ fontSize: 14, lineHeight: 1.45, marginBottom: 8 }}>{role.body}</div>
                <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.4, marginBottom: 10 }}>{role.inApp}</div>
                <button
                  type="button"
                  onClick={() => chooseRole(role.id)}
                  style={{ ...btnBase, width: "100%", background: theme.fill.primary, color: theme.text.onPrimary, border: "none" }}
                >
                  Jag är {role.title}
                </button>
              </div>
            ))}
          </div>
        )}
    </>
  );
}
