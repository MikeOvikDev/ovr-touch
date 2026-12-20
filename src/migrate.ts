import { STORAGE_KEY, makeInitialState } from "./demoData";
import {
  KV_MATCH_STATE,
  META_MIGRATED,
  STORE_KV,
  STORE_META,
  idbGet,
  idbPut,
} from "./idb";
import { reconcileOutboxWithEvents, type ProtocolSeal } from "./outbox";
import { upcastState } from "./schema";
import type { DemoState } from "./types";

export interface MigrationResult {
  state: DemoState;
  migratedFromLocalStorage: boolean;
}

function readLocalStorage(): Storage | null {
  try {
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    return null;
  }
  return null;
}

export function protocolSealFromState(state: DemoState): ProtocolSeal {
  const signed = typeof state.signedAt === "string" && state.signedAt.length > 0;
  // Bekräftat = båda lagledarna har godkänt protokollet i demoläget.
  const confirmed = state.approve?.home === true && state.approve?.away === true;
  return { signed, confirmed };
}

export function parseStoredState(raw: unknown): DemoState | null {
  return upcastState(raw, makeInitialState());
}

/**
 * Läser matchläge från IndexedDB. Om databasen är tom migreras
 * `localStorage`-nyckeln `ovr_touch_demo_v1` och den gamla posten tas bort
 * först när IndexedDB-skrivningen har lyckats.
 */
export async function loadOrMigrateState(): Promise<MigrationResult> {
  const existing = await idbGet<unknown>(STORE_KV, KV_MATCH_STATE);
  if (existing !== undefined) {
    const parsed = parseStoredState(existing);
    return { state: parsed ?? makeInitialState(), migratedFromLocalStorage: false };
  }

  const storage = readLocalStorage();
  const raw = storage?.getItem(STORAGE_KEY) ?? null;
  if (raw) {
    try {
      const parsedJson: unknown = JSON.parse(raw);
      const migrated = parseStoredState(parsedJson);
      if (migrated) {
        await idbPut(STORE_KV, migrated, KV_MATCH_STATE);
        await reconcileOutboxWithEvents(migrated.events, protocolSealFromState(migrated));
        await idbPut(STORE_META, true, META_MIGRATED);
        storage?.removeItem(STORAGE_KEY);
        return { state: migrated, migratedFromLocalStorage: true };
      }
    } catch {
      // Trasig localStorage-post ignoreras; demon startar från initialläge.
    }
  }

  const fresh = makeInitialState();
  await idbPut(STORE_KV, fresh, KV_MATCH_STATE);
  return { state: fresh, migratedFromLocalStorage: false };
}
