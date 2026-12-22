/** Tillståndsnamn enligt spec 4 och ADR-0017 beslut 4.1. Svenska namn i kod och UI. */
export const MATCH_MODES = [
  "FORBEREDELSE",
  "KLAR_FOR_START",
  "KLOCKAN_GAR",
  "KLOCKAN_STOPPAD",
  "PERIODPAUS",
  "SHOOTOUT",
  "AVSLUTAD",
] as const;

export type MatchMode = (typeof MATCH_MODES)[number];

export const MATCH_MODE_LABELS: Record<MatchMode, string> = {
  FORBEREDELSE: "Förberedelse",
  KLAR_FOR_START: "Klar för start",
  KLOCKAN_GAR: "Klockan går",
  KLOCKAN_STOPPAD: "Klockan stoppad",
  PERIODPAUS: "Periodpaus",
  SHOOTOUT: "Straffläggning",
  AVSLUTAD: "Avslutad",
};

export type PhaseKey = "prep" | "ready" | "running" | "stopped" | "intermission" | "shootout" | "end";

export const MODE_TO_PHASE: Record<MatchMode, PhaseKey> = {
  FORBEREDELSE: "prep",
  KLAR_FOR_START: "ready",
  KLOCKAN_GAR: "running",
  KLOCKAN_STOPPAD: "stopped",
  PERIODPAUS: "intermission",
  SHOOTOUT: "shootout",
  AVSLUTAD: "end",
};
