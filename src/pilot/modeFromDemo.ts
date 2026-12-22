import type { MatchMode } from "../domain/matchMode";

export const READY_KEY = "ovr_touch_ready_for_start";

export function modeFromDemo(
  phase: string | undefined,
  clockRunning: boolean,
  pauseActive: boolean,
  readyForStart = false
): MatchMode {
  if (phase === "end") return "AVSLUTAD";
  if (phase === "prep" && readyForStart) return "KLAR_FOR_START";
  if (phase === "prep") return "FORBEREDELSE";
  if (pauseActive) return "PERIODPAUS";
  if (clockRunning) return "KLOCKAN_GAR";
  if (phase === "match") return "KLOCKAN_STOPPAD";
  return "FORBEREDELSE";
}
