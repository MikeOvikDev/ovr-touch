/** Styr när en väntande service worker får ta över. */

export function canApplyPwaUpdate(clockRunning: boolean, phase: string | undefined): boolean {
  return !clockRunning || phase === "end";
}

export function pwaUpdateHint(clockRunning: boolean, phase: string | undefined): string {
  if (canApplyPwaUpdate(clockRunning, phase)) return "Ny version finns";
  return "Ny version finns. Uppdatering väntar tills klockan är stoppad eller matchen är avslutad.";
}
