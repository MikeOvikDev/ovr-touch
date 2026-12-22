/** Visas där regelhänvisningar eller regelnummer från SIF:s regelbok förekommer. V12 är inte gjord. */
export const RULES_UNVERIFIED_NOTICE =
  "Regelhänvisningar och regelnummer från SIF:s regelbok är overifierade. V12 är inte gjord.";

export function markRuleReference(text: string): string {
  if (!/regel/i.test(text)) return text;
  if (/overifierad/i.test(text)) return text;
  return text + " (overifierad)";
}
