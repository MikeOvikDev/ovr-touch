/**
 * Kodlistor för händelseloggen. Ingen fritext i loggen (spec 6.3, K3).
 * OffenceCode och regelhänvisningar är OVERIFIERADE mot SIF:s regelbok
 * och "Rättningar 2025–2026, revision 1".
 */

export const CORRECTION_REASONS = [
  "WRONG_PLAYER",
  "WRONG_ASSIST",
  "WRONG_TEAM",
  "WRONG_TIME",
  "WRONG_PENALTY",
  "GOAL_DISALLOWED",
  "DUPLICATE",
  "REFEREE_DECISION",
  "ENTRY_ERROR",
] as const;

export type CorrectionReason = (typeof CORRECTION_REASONS)[number];

export const UNREADY_REASONS = [
  "ROSTER_CHANGE",
  "OFFICIALS_CHANGE",
  "SETTINGS_ERROR",
  "DELAYED_START",
  "OTHER_ADMIN",
] as const;

export type UnreadyReason = (typeof UNREADY_REASONS)[number];

/** Regelbrottskoder utan regelnummer. Alla koder är OVERIFIERADE. */
export const OFFENCE_CODES = [
  "BOARDING",
  "BUTT_ENDING",
  "CHARGING",
  "CHECKING_FROM_BEHIND",
  "CHECK_TO_HEAD",
  "CROSS_CHECKING",
  "DELAY_OF_GAME",
  "DIVING",
  "ELBOWING",
  "FIGHTING",
  "HIGH_STICKING",
  "HOLDING",
  "HOLDING_STICK",
  "HOOKING",
  "INTERFERENCE",
  "KNEEING",
  "ROUGHING",
  "SLASHING",
  "SPEARING",
  "TRIPPING",
  "TOO_MANY_MEN",
  "ILLEGAL_EQUIPMENT",
  "UNSPORTSMANLIKE",
  "ABUSE_OF_OFFICIALS",
  "MISCONDUCT",
  "GAME_MISCONDUCT",
  "MATCH_PENALTY",
  "OTHER_RULE",
] as const;

export type OffenceCode = (typeof OFFENCE_CODES)[number];

export const OFFENCE_LABELS_SV: Record<OffenceCode, string> = {
  BOARDING: "Tackling mot sargen",
  BUTT_ENDING: "Stötning med klubbtoppen",
  CHARGING: "Fysisk påhoppning",
  CHECKING_FROM_BEHIND: "Tackling bakifrån",
  CHECK_TO_HEAD: "Tackling mot huvud- och nackregionen",
  CROSS_CHECKING: "Crosschecking",
  DELAY_OF_GAME: "Fördröjning av spelet",
  DIVING: "Filmning",
  ELBOWING: "Armbågstackling",
  FIGHTING: "Slagsmål",
  HIGH_STICKING: "Hög klubba",
  HOLDING: "Fasthållning",
  HOLDING_STICK: "Fasthållning av klubba",
  HOOKING: "Hakning",
  INTERFERENCE: "Obstruktion",
  KNEEING: "Knätackling",
  ROUGHING: "Ruffighet",
  SLASHING: "Slashing",
  SPEARING: "Spearing",
  TRIPPING: "Fällning",
  TOO_MANY_MEN: "För många spelare på isen",
  ILLEGAL_EQUIPMENT: "Otillåten utrustning",
  UNSPORTSMANLIKE: "Osportsligt uppträdande",
  ABUSE_OF_OFFICIALS: "Ovårdat språk eller uppträdande mot funktionär",
  MISCONDUCT: "Personligt straff",
  GAME_MISCONDUCT: "Matchstraff GM",
  MATCH_PENALTY: "Matchstraff MP",
  OTHER_RULE: "annat regelbrott",
};

export const AMEND_PATCH_FIELDS = [
  "team",
  "playerNo",
  "assist1",
  "assist2",
  "timeStr",
  "period",
  "minutes",
  "offenceCode",
  "gs",
  "eng",
] as const;

export type AmendPatchField = (typeof AMEND_PATCH_FIELDS)[number];

export function isCorrectionReason(value: unknown): value is CorrectionReason {
  return typeof value === "string" && (CORRECTION_REASONS as readonly string[]).includes(value);
}

export function isUnreadyReason(value: unknown): value is UnreadyReason {
  return typeof value === "string" && (UNREADY_REASONS as readonly string[]).includes(value);
}

export function isOffenceCode(value: unknown): value is OffenceCode {
  return typeof value === "string" && (OFFENCE_CODES as readonly string[]).includes(value);
}
