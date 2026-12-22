/** Styr när en väntande service worker får ta över. */

export function canApplyPwaUpdate(phase: string | undefined): boolean {
  const current = phase ?? "prep";
  return current === "prep" || current === "end";
}

export function pwaUpdateHint(phase: string | undefined): string {
  if (canApplyPwaUpdate(phase)) return "Ny version finns";
  return "Ny version finns. Uppdatering väntar tills matchen inte har startat eller är avslutad.";
}
