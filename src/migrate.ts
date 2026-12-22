import { STORAGE_KEY, makeInitialState } from "./demoData";
import {
  KV_MATCH_STATE,
  KV_MIGRATION_STAGING,
  META_MIGRATED,
  META_MIGRATION_VERIFIED,
  STORE_KV,
  STORE_META,
  idbDelete,
  idbGet,
  idbPut,
} from "./idb";
import { reconcileOutboxWithEvents, type ProtocolSeal } from "./outbox";
import { quarantineRaw } from "./quarantine";
import { migratedStateMatches, validateStoredState } from "./storageValidate";
import type { DemoState } from "./types";

export interface MigrationResult {
  state: DemoState;
  migratedFromLocalStorage: boolean;
  notice: string | null;
  quarantined: boolean;
}

export const NOTICE_QUARANTINE =
  "Sparat matchläge kunde inte läsas och har lagts i karantän. Originalet finns kvar och har inte raderats.";
export const NOTICE_VERIFY_FAILED =
  "Migreringen till IndexedDB kunde inte verifieras. Originalet finns kvar och har inte raderats.";
export const NOTICE_QUARANTINE_FAILED =
  "Sparat matchläge är ogiltigt och kunde inte läggas i karantän. Originalet finns kvar och har inte raderats.";

/** Testhakar. Produktionen använder IndexedDB oförändrat. */
export const migrationTestHooks = {
  readMatchState: async (): Promise<unknown> => idbGet<unknown>(STORE_KV, KV_MATCH_STATE),
};

function readLocalStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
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

function memoryFallback(): DemoState {
  return makeInitialState();
}

async function readValidIdbState(): Promise<DemoState | null> {
  const existing = await idbGet<unknown>(STORE_KV, KV_MATCH_STATE);
  if (existing === undefined) return null;
  const parsed = validateStoredState(existing);
  return parsed.ok ? parsed.state : null;
}

async function quarantineAndKeep(input: {
  source: "localStorage" | "indexeddb";
  key: string;
  raw: string;
  reason: string;
}): Promise<MigrationResult> {
  try {
    await quarantineRaw(input);
    try {
      readLocalStorage()?.setItem(STORAGE_KEY + "_quarantine", input.raw);
    } catch {
      // IndexedDB-karantänen är den primära kopian. Originalnyckeln lämnas orörd.
    }
    const idbState = await readValidIdbState();
    return {
      state: idbState ?? memoryFallback(),
      migratedFromLocalStorage: false,
      notice: NOTICE_QUARANTINE + " Orsak: " + input.reason + ".",
      quarantined: true,
    };
  } catch {
    return {
      state: memoryFallback(),
      migratedFromLocalStorage: false,
      notice: NOTICE_QUARANTINE_FAILED + " Orsak: " + input.reason + ".",
      quarantined: true,
    };
  }
}

async function commitVerifiedMigration(state: DemoState, storage: Storage | null): Promise<boolean> {
  await idbPut(STORE_KV, state, KV_MIGRATION_STAGING);
  const staged = await idbGet<unknown>(STORE_KV, KV_MIGRATION_STAGING);
  if (!migratedStateMatches(state, staged)) return false;

  const previous = await idbGet<unknown>(STORE_KV, KV_MATCH_STATE);
  await idbPut(STORE_KV, state, KV_MATCH_STATE);
  const readBack = await migrationTestHooks.readMatchState();
  if (!migratedStateMatches(state, readBack)) {
    if (previous === undefined) await idbDelete(STORE_KV, KV_MATCH_STATE);
    else await idbPut(STORE_KV, previous, KV_MATCH_STATE);
    return false;
  }

  await reconcileOutboxWithEvents(state.events, protocolSealFromState(state));
  await idbPut(STORE_META, true, META_MIGRATED);
  await idbPut(STORE_META, true, META_MIGRATION_VERIFIED);
  await idbDelete(STORE_KV, KV_MIGRATION_STAGING);

  const verified = await idbGet<boolean>(STORE_META, META_MIGRATION_VERIFIED);
  if (verified !== true) return false;

  storage?.removeItem(STORAGE_KEY);
  return storage?.getItem(STORAGE_KEY) == null;
}

/**
 * Läser matchläge från IndexedDB. Om `localStorage` fortfarande har originaldata
 * migreras den först. Originalet raderas först när skrivningen är verifierad.
 * Ogiltiga poster läggs i karantän och originalet lämnas orört.
 */
export async function loadOrMigrateState(): Promise<MigrationResult> {
  const storage = readLocalStorage();
  const rawLocal = storage?.getItem(STORAGE_KEY) ?? null;

  if (rawLocal !== null) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(rawLocal);
    } catch {
      return quarantineAndKeep({
        source: "localStorage",
        key: STORAGE_KEY,
        raw: rawLocal,
        reason: "ogiltig JSON",
      });
    }

    const validated = validateStoredState(parsedJson);
    if (!validated.ok) {
      return quarantineAndKeep({
        source: "localStorage",
        key: STORAGE_KEY,
        raw: rawLocal,
        reason: validated.reason,
      });
    }

    const verified = await commitVerifiedMigration(validated.state, storage);
    if (!verified) {
      return {
        state: memoryFallback(),
        migratedFromLocalStorage: false,
        notice: NOTICE_VERIFY_FAILED,
        quarantined: false,
      };
    }
    return {
      state: validated.state,
      migratedFromLocalStorage: true,
      notice: null,
      quarantined: false,
    };
  }

  const existing = await idbGet<unknown>(STORE_KV, KV_MATCH_STATE);
  if (existing !== undefined) {
    const parsed = validateStoredState(existing);
    if (!parsed.ok) {
      return quarantineAndKeep({
        source: "indexeddb",
        key: KV_MATCH_STATE,
        raw: JSON.stringify(existing),
        reason: parsed.reason,
      });
    }
    return {
      state: parsed.state,
      migratedFromLocalStorage: false,
      notice: null,
      quarantined: false,
    };
  }

  return {
    state: memoryFallback(),
    migratedFromLocalStorage: false,
    notice: null,
    quarantined: false,
  };
}
