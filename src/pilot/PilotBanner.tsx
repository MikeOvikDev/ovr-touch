import { MATCH_MODE_LABELS } from "../domain/matchMode";
import { useMatchUi } from "../state/MatchUiContext";
import { modeFromDemo, READY_KEY } from "./modeFromDemo";

export function PilotBanner() {
  const { theme, state, clockRunning, pause } = useMatchUi();
  const ready = typeof localStorage !== "undefined" && localStorage.getItem(READY_KEY) === "1" && state.phase === "prep";
  const mode = modeFromDemo(state.phase, clockRunning, pause.active, ready);
  return (
    <div
      role="status"
      style={{
        padding: 10,
        borderRadius: theme.radius.lg,
        border: "1px solid " + theme.border.strong,
        background: theme.fill.warningSubtle,
        color: theme.text.primary,
        fontSize: 14,
        fontWeight: 700,
      }}
    >
      DEMOLÄGE · bara påhittade lag · {MATCH_MODE_LABELS[mode]}
      {mode === "KLAR_FOR_START" ? " – inväntar nedsläpp" : ""}
    </div>
  );
}
