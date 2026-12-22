/** Roller i piloten. ADR-0020 och spec avsnitt 5. Ingen roll är förvald. */
export const PILOT_ROLES = [
  "tidtagare",
  "ovr",
  "speaker",
  "boxSekretariat",
  "boxBortre",
  "lagledare",
  "foreningsadmin",
  "hubbvy",
  "askadare",
] as const;

export type PilotRole = (typeof PILOT_ROLES)[number];

export const BOX_ROLES: readonly PilotRole[] = ["boxSekretariat", "boxBortre"];

export function isPilotRole(value: unknown): value is PilotRole {
  return typeof value === "string" && (PILOT_ROLES as readonly string[]).includes(value);
}

export function isBoxRole(role: PilotRole | null | undefined): boolean {
  return role === "boxSekretariat" || role === "boxBortre";
}

export function isReadOnlyRole(role: PilotRole | null | undefined): boolean {
  return role === "hubbvy" || role === "askadare";
}
