/** P4: live-läget är tekniskt spärrat i klienten, inte bara dolt. */
export function assertClientDemoMode(dataMode: string): void {
  if (dataMode !== "demo") {
    const error = new Error("Skarp match kräver hårdvarubunden nyckel.");
    error.name = "HW_KEY_REQUIRED";
    throw error;
  }
}
