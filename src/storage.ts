import { STORAGE_KEY, makeInitialState } from "./demoData";
import { KV_MATCH_STATE, STORE_KV, idbPut, resetOvrDb } from "./idb";
import { loadOrMigrateState, protocolSealFromState } from "./migrate";
import {
  clearOutboxForNewMatch,
  flushOutbox,
  reconcileOutboxWithEvents,
} from "./outbox";
import type { RoleKey } from "./matchLogic";
import type { SyncTransport } from "./syncTransport";
import type { DemoState, TabKey } from "./types";
import { uuidv7 } from "./uuidv7";

export const QUARANTINE_KEY = STORAGE_KEY + "_quarantine";

export interface LoadOutcome {
  state: DemoState;
  error: string | null;
  persist: boolean;
}

let cachedState: DemoState | null = null;
let storageNotice: string | null = null;
let persistAllowed = true;
let initPromise: Promise<void> | null = null;
let writeChain: Promise<void> = Promise.resolve();

function enqueueWrite(task: () => Promise<void>): void {
  writeChain = writeChain.then(task, task);
}

async function persistState(state: DemoState): Promise<void> {
  await idbPut(STORE_KV, state, KV_MATCH_STATE);
  await reconcileOutboxWithEvents(state.events, protocolSealFromState(state));
}

/**
 * Öppnar IndexedDB, migrerar eventuellt läge från localStorage och fyller
 * minnescachen. Måste köras innan React läser `loadMatch`.
 */
export async function initStorage(): Promise<void> {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    try {
      const loaded = await loadOrMigrateState();
      cachedState = loaded.state;
      storageNotice = loaded.notice;
      persistAllowed = !loaded.quarantined && loaded.notice === null;
    } catch {
      cachedState = makeInitialState();
      storageNotice = "Kunde inte läsa sparat matchläge. Originaldata har inte raderats.";
      persistAllowed = false;
    }
  })();
  return initPromise;
}

export function loadMatch(): LoadOutcome {
  return {
    state: cachedState ?? makeInitialState(),
    error: storageNotice,
    persist: persistAllowed,
  };
}

export function loadState(): DemoState {
  return loadMatch().state;
}

export function getStorageNotice(): string | null {
  return storageNotice;
}

export function saveState(state: DemoState): void {
  if (!persistAllowed) return;
  cachedState = state;
  enqueueWrite(async () => {
    try {
      await persistState(state);
    } catch {
      // Om lagringen är full eller blockerad fortsätter demon i minnet.
    }
  });
}

/** Väntar tills köade IndexedDB-skrivningar är klara. Används av tester. */
export async function whenStorageIdle(): Promise<void> {
  await writeChain;
}

export async function resetPersistedMatch(): Promise<void> {
  const fresh = makeInitialState();
  cachedState = fresh;
  persistAllowed = true;
  storageNotice = null;
  enqueueWrite(async () => {
    try {
      await clearOutboxForNewMatch();
      await idbPut(STORE_KV, fresh, KV_MATCH_STATE);
    } catch {
      // Demon fortsätter i minnet.
    }
  });
  await whenStorageIdle();
}

export async function syncPendingOutbox(transport: SyncTransport): Promise<void> {
  await whenStorageIdle();
  await flushOutbox(transport);
}

/** Glömmer minnescachen men lämnar IndexedDB. Simulerar omladdning i tester. */
export async function forgetStorageCacheForTests(): Promise<void> {
  await whenStorageIdle();
  cachedState = null;
  storageNotice = null;
  persistAllowed = true;
  initPromise = null;
  writeChain = Promise.resolve();
}

/** Nollställer databas och cache. Bara för tester. */
export async function resetStorageForTests(): Promise<void> {
  await forgetStorageCacheForTests();
  localStorage.clear();
  await resetOvrDb();
}

export function visibleTabs(role?: RoleKey | null): { id: TabKey; label: string }[] {
  if (role === "tidtagare") {
    return [
      { id: "match", label: "Klocka" },
      { id: "music", label: "Inställn." },
    ];
  }
  if (role === "speaker") {
    return [
      { id: "speaker", label: "Speaker" },
      { id: "music", label: "Inställn." },
    ];
  }
  if (role === "boxSekretariat" || role === "boxBortre") {
    return [{ id: "box", label: "Bås" }];
  }
  return [
    { id: "match", label: "Match" },
    { id: "lineup", label: "Lag" },
    { id: "log", label: "Logg" },
    { id: "music", label: "Inställn." },
  ];
}

export function tabForRole(role?: RoleKey | null): TabKey {
  if (!role) return "intro";
  if (role === "speaker") return "speaker";
  if (role === "boxSekretariat" || role === "boxBortre") return "box";
  return "match";
}

export function nowHHMM(): string {
  return new Date().toTimeString().slice(0, 5);
}

export function newEventId(): string {
  return uuidv7();
}

export function shuffledList(a: number[]): number[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const t = b[i];
    const u = b[j];
    if (t === undefined || u === undefined) continue;
    b[i] = u;
    b[j] = t;
  }
  return b;
}
