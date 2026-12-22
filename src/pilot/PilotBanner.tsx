import { MATCH_MODE_LABELS, type MatchMode } from "../domain/matchMode";
import { useMatchUi } from "../state/MatchUiContext";

export function modeFromDemo(phase: string | undefined, clockRunning: boolean, pauseActive: boolean): MatchMode {
  if (phase === "end") return "AVSLUTAD";
  if (phase === "prep") return "FORBEREDELSE";
  if (pauseActive) return "PERIODPAUS";
  if (clockRunning) return "KLOCKAN_GAR";
  if (phase === "match") return "KLOCKAN_STOPPAD";
  return "FORBEREDELSE";
}

export function PilotBanner() {
  const { theme, state, clockRunning, pause } = useMatchUi();
  const mode = modeFromDemo(state.phase, clockRunning, pause.active);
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
