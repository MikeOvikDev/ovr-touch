/**
 * Skapa match. Spärren mot skarpt läge ligger i en enda kontrollpunkt
 * och kan inte slås av med flagga, miljövariabel eller inställning (LA2).
 */

export type DataMode = "demo" | "live";

export interface CreateMatchRequest {
  matchId: string;
  dataMode: DataMode;
  homeName: string;
  awayName: string;
  rulesVersion: string;
}

export interface KeyBinding {
  hardwareBound: boolean;
}

export type CreateMatchResult =
  | { ok: true; matchId: string; dataMode: DataMode }
  | { ok: false; code: "HW_KEY_REQUIRED"; message: string };

/**
 * Enda kontrollpunkten för skarpt läge.
 * hardwareBound kommer från nyckelhanteringen, inte från konfiguration.
 */
export function assertLiveMatchAllowed(dataMode: DataMode, binding: KeyBinding): CreateMatchResult | null {
  if (dataMode !== "demo" && binding.hardwareBound !== true) {
    return {
      ok: false,
      code: "HW_KEY_REQUIRED",
      message: "Skarp match kräver hårdvarubunden nyckel.",
    };
  }
  return null;
}

export function createMatch(request: CreateMatchRequest, binding: KeyBinding): CreateMatchResult {
  const blocked = assertLiveMatchAllowed(request.dataMode, binding);
  if (blocked) return blocked;
  return { ok: true, matchId: request.matchId, dataMode: request.dataMode };
}
