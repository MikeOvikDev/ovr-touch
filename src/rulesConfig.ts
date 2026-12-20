/**
 * Konfigurerbara hockeyregler.
 * Standardvärden följer SIF/IIHF där regeln är tydlig.
 * Avvikelser och tolkningar dokumenteras i PR:en.
 */
export interface HockeyRulesConfig {
  /** Utespelare per lag i ordinarie period. */
  regulationSkaters: number;
  /** Utespelare per lag i övertid. SIF TB: 3. 4 är valbart för serier med 4 mot 4. */
  otSkaters: 3 | 4;
  /** Högst så många utvisningar per lag räknas på isen samtidigt (Regel 26). */
  maxServingPerTeam: number;
  /** Ett lag ska aldrig ha färre utespelare än så här. */
  minSkaters: number;
  /** Powerplaymål avslutar en mindre utvisning (Regel 16.2). */
  ppGoalCancelsMinor: boolean;
  /**
   * Vilken mindre utvisning som upphör vid powerplaymål.
   * SIF Regel 16.2: den med minst tid kvar.
   */
  ppCancelPolicy: "least_remaining";
  /**
   * Om två mindre utvisningar har samma tid kvar ska lagkaptenen välja.
   * Appen kan inte fråga kaptenen, så den först påbörjade väljs.
   */
  ppCancelTieBreak: "first_assessed";
  /** Gles klocklogg: spara en tick högst så här ofta, i sekunder speltid. */
  clockTickLogIntervalSec: number;
}

export const DEFAULT_HOCKEY_RULES: HockeyRulesConfig = {
  regulationSkaters: 5,
  otSkaters: 3,
  maxServingPerTeam: 2,
  minSkaters: 3,
  ppGoalCancelsMinor: true,
  ppCancelPolicy: "least_remaining",
  ppCancelTieBreak: "first_assessed",
  clockTickLogIntervalSec: 10,
};

export function hockeyRulesFromState(state: {
  otSkaters?: 3 | 4;
  hockeyRules?: Partial<HockeyRulesConfig>;
}): HockeyRulesConfig {
  return {
    ...DEFAULT_HOCKEY_RULES,
    ...state.hockeyRules,
    otSkaters: state.otSkaters ?? state.hockeyRules?.otSkaters ?? DEFAULT_HOCKEY_RULES.otSkaters,
  };
}
