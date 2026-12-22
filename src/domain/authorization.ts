import type { MatchMode } from "./matchMode";
import type { PilotRole } from "./roles";
import { isBoxRole, isReadOnlyRole } from "./roles";
import type { PilotEventType } from "./events";

export type Permission = "R" | "W" | "RATT" | "-";

export function canControlClockPrimary(role: PilotRole | null | undefined): boolean {
  return role === "tidtagare";
}

export function canControlClockReserve(role: PilotRole | null | undefined): boolean {
  return role === "ovr";
}

export function canControlClock(role: PilotRole | null | undefined): boolean {
  return canControlClockPrimary(role) || canControlClockReserve(role);
}

export function permissionFor(
  role: PilotRole | null | undefined,
  action: PilotEventType | "clock_tick" | "clock_elapsed",
  mode: MatchMode
): Permission {
  if (!role || isReadOnlyRole(role)) return action === "speaker_ack" ? "R" : "R";
  if (role === "lagledare" || role === "foreningsadmin") return "R";

  if (action === "clock" || action === "clock_tick" || action === "clock_elapsed") {
    if (role === "tidtagare") return "W";
    if (role === "ovr") return "W";
    return "-";
  }
  if (action === "match_ready" || action === "match_unready" || action === "match_end") {
    return role === "ovr" ? "W" : "R";
  }
  if (action === "announcement_trigger") return role === "tidtagare" ? "W" : "-";
  if (action === "goal" || action === "penalty" || action === "goalie" || action === "timeout") {
    if (role !== "ovr") return "-";
    if (mode === "KLOCKAN_STOPPAD" || mode === "PERIODPAUS") return "W";
    if (mode === "KLOCKAN_GAR") return "W";
    return "-";
  }
  if (action === "amend" || action === "void") return role === "ovr" ? "RATT" : "-";
  if (action === "shot") {
    if (mode === "SHOOTOUT") return "-";
    if (role === "ovr" || isBoxRole(role)) return "W";
    return "-";
  }
  if (action === "speaker_ack" || action === "speaker_skip") {
    if (role === "speaker") return "W";
    if (role === "ovr" && action === "speaker_ack") return "W";
    return "R";
  }
  if (action === "shootout_start") {
    if (role === "tidtagare" || role === "ovr") return "W";
    return "-";
  }
  if (action === "shootout_attempt") return role === "ovr" ? "W" : "-";
  if (action === "pause") return role === "tidtagare" ? "W" : "R";
  if (action === "period_advance") return role === "tidtagare" || role === "ovr" ? "W" : "R";
  return "R";
}

export function writesBlockedDuringRecovery(role: PilotRole | null | undefined): boolean {
  return role !== "tidtagare" && role !== "ovr";
}
