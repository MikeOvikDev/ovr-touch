import { DEFAULT_HOCKEY_RULES, type HockeyRulesConfig } from "../rulesConfig";

/**
 * Regelinställningar per serie. Regelnummer, offence-koder, kvittning och
 * straffläggning är OVERIFIERADE mot SIF:s regelbok (V6, V12).
 */
export interface SeriesRules extends HockeyRulesConfig {
  rulesVersion: string;
  verified: false;
  overtimeEnabled: boolean;
  shootoutEnabled: boolean;
  shootoutRounds: number;
  shootoutSuddenDeath: boolean;
  /** SIF-praxis: matchmålet räknas som ett mål till vinnaren. OVERIFIERAT. */
  shootoutWinnerGoalCounts: boolean;
  offsettingCheckboxSufficient: boolean;
  periodLenSec: number;
  otLenSec: number;
  numPeriods: 2 | 3;
  inputWindowSec: number;
}

export const RULES_VERSION_UNVERIFIED = "SIF-2025-2026-r1";

export const DEFAULT_SERIES_RULES: SeriesRules = {
  ...DEFAULT_HOCKEY_RULES,
  rulesVersion: RULES_VERSION_UNVERIFIED,
  verified: false,
  overtimeEnabled: true,
  shootoutEnabled: true,
  shootoutRounds: 3,
  shootoutSuddenDeath: true,
  shootoutWinnerGoalCounts: true,
  offsettingCheckboxSufficient: true,
  periodLenSec: 20 * 60,
  otLenSec: 5 * 60,
  numPeriods: 3,
  inputWindowSec: 120,
};

export const SERIES_WITHOUT_OVERTIME: SeriesRules = {
  ...DEFAULT_SERIES_RULES,
  overtimeEnabled: false,
  shootoutEnabled: false,
};

export function seriesRulesFor(rulesVersion: string, overrides?: Partial<SeriesRules>): SeriesRules {
  return {
    ...DEFAULT_SERIES_RULES,
    ...overrides,
    rulesVersion,
    verified: false,
  };
}

export function lastRegulationPeriod(rules: SeriesRules): "P2" | "P3" {
  return rules.numPeriods === 2 ? "P2" : "P3";
}

export function periodLengthFor(period: "P1" | "P2" | "P3" | "OT", rules: SeriesRules): number {
  return period === "OT" ? rules.otLenSec : rules.periodLenSec;
}
