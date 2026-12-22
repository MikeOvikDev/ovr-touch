import { canControlClock, type MatchEvent, type RoleKey } from "../matchLogic";
import { matchReducer } from "../reducer";
import type { DemoState } from "../types";

export interface ClockRecoveryGate {
  pending: boolean;
  warning: string | null;
}

/** Nollställning avbryter ett väntande återställningsstopp. */
export function clearClockRecoveryOnReset(): ClockRecoveryGate {
  return { pending: false, warning: null };
}

/** Rollen som ska logga återställningsstopp när den väljs, annars null. */
export function recoveryRoleOnChoose(pending: boolean, role: RoleKey): RoleKey | null {
  if (!pending) return null;
  return canControlClock(role) ? role : null;
}

/**
 * Samma ordning som resetDemo följt av rollval: rensa väntande stopp,
 * nollställ läget och välj roll. Loggar återställningsstopp bara om
 * stoppet fortfarande väntar.
 */
export function stateAfterResetThenChooseRole(
  state: DemoState,
  role: RoleKey,
  recoveryEvent: MatchEvent,
): { state: DemoState; gate: ClockRecoveryGate } {
  const gate = clearClockRecoveryOnReset();
  let next = matchReducer(state, { type: "reset" });
  next = matchReducer(next, { type: "choose_role", role });
  const logRole = recoveryRoleOnChoose(gate.pending, role);
  if (logRole) {
    next = matchReducer(next, {
      type: "append_event",
      event: { ...recoveryEvent, actorRole: logRole, reason: "recovery" },
    });
  }
  return { state: next, gate };
}
