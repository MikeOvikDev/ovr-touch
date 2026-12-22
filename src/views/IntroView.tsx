import {
  ROLES,
} from "../matchLogic";
import { useMatchUi } from "../state/MatchUiContext";

export function IntroView() {
  const { theme, tab, chooseRole, patchState, cardStyle, btnBase } = useMatchUi();
  return (
    <>
        {tab === "intro" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            <div style={cardStyle}>
              <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 6 }}>Kom igång</div>
              <div style={{ fontSize: 14, color: theme.text.secondary, lineHeight: 1.45 }}>
                Välj match och roll. Ingen roll är förvald. Demomatcher: Hemmalaget mot Bortalaget, och Norrskens HK mot Fjällbackens IF.
              </div>
              <div style={{ fontSize: 13, color: theme.text.secondary, marginTop: 8 }}>
                Roller i piloten: tidtagare, sekreterare, speaker, utvisningsbås, lagledare, föreningsadmin, hubbvy och åskådare. Manuellt läge märks overifierad roll.
              </div>
            </div>
            {ROLES.map((role) => (
              <div key={role.id} style={cardStyle}>
                <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 6 }}>{role.title}</div>
                <div style={{ fontSize: 14, lineHeight: 1.45, marginBottom: 8 }}>{role.body}</div>
                <div style={{ fontSize: 13, color: theme.text.secondary, lineHeight: 1.4, marginBottom: 10 }}>
                  {role.id === "speaker"
                    ? "I appen ser du nästa utrop, kvitterar det som uppläst och följer pågående utvisningar."
                    : role.id === "boxSekretariat" || role.id === "boxBortre"
                      ? "I appen väljer du vilket lag båset tar emot. Laget följer med hela matchen även när lagen byter sida. Du räknar skott mot målet på din sida och får en varning 10 sekunder innan en utvisning går ut."
                      : role.id === "ovr" || role.id === "tidtagare"
                        ? role.inApp + " Bara tidtagaren och OVR kan starta och stoppa klockan."
                        : role.inApp}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (role.id === "boxSekretariat" || role.id === "boxBortre") {
                      patchState({ boxTeam: null });
                    }
                    chooseRole(role.id);
                  }}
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
