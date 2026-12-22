import { STORAGE_KEY, makeInitialState } from "./demoData";
import { KV_MATCH_STATE, STORE_KV, idbPut, resetOvrDb } from "./idb";
import { loadOrMigrateState, protocolSealFromState } from "./migrate";
import { findQuarantineByRaw, quarantineRaw } from "./quarantine";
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
let writeError: string | null = null;
let initPromise: Promise<void> | null = null;
let writeChain: Promise<void> = Promise.resolve();
const writeErrorListeners = new Set<() => void>();

function setWriteError(message: string | null): void {
  writeError = message;
  for (const listener of writeErrorListeners) listener();
}

function describeWriteError(error: unknown): string {
  if (error instanceof DOMException && error.name === "QuotaExceededError") {
    return "Kunde inte spara matchläget. Lagringen är full.";
  }
  if (error instanceof Error && error.name === "QuotaExceededError") {
    return "Kunde inte spara matchläget. Lagringen är full.";
  }
  return "Kunde inte spara matchläget.";
}

/** Testhake. Produktionen skriver via persistState. */
export const storageTestHooks = {
  persist: persistState,
};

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
      setWriteError(null);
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

export function getStorageWriteError(): string | null {
  return writeError;
}

export function subscribeStorageWriteError(listener: () => void): () => void {
  writeErrorListeners.add(listener);
  return () => {
    writeErrorListeners.delete(listener);
  };
}

export function saveState(state: DemoState): void {
  if (!persistAllowed) return;
  cachedState = state;
  enqueueWrite(async () => {
    try {
      await storageTestHooks.persist(state);
      setWriteError(null);
    } catch (error) {
      setWriteError(describeWriteError(error));
    }
  });
}

/** Väntar tills köade IndexedDB-skrivningar är klara. Används av tester. */
export async function whenStorageIdle(): Promise<void> {
  await writeChain;
}

function readLocalStorage(): Storage | null {
  try {
    if (typeof window !== "undefined" && window.localStorage) return window.localStorage;
    if (typeof localStorage !== "undefined") return localStorage;
  } catch {
    return null;
  }
  return null;
}

async function clearBrokenOriginalAfterQuarantine(): Promise<void> {
  const storage = readLocalStorage();
  const raw = storage?.getItem(STORAGE_KEY) ?? null;
  if (raw === null) return;

  let record = await findQuarantineByRaw("localStorage", raw);
  if (!record) {
    record = await quarantineRaw({
      source: "localStorage",
      key: STORAGE_KEY,
      raw,
      reason: "nollställning efter karantän",
    });
  }
  if (record.raw !== raw) {
    throw new Error("Karantänkopian kunde inte verifieras");
  }
  storage?.setItem(QUARANTINE_KEY, raw);
  storage?.removeItem(STORAGE_KEY);
  if (storage?.getItem(STORAGE_KEY) != null) {
    throw new Error("Originalet kunde inte tas bort efter verifierad karantän");
  }
}

export async function resetPersistedMatch(): Promise<void> {
  const fresh = makeInitialState();
  cachedState = fresh;
  persistAllowed = true;
  storageNotice = null;
  setWriteError(null);
  enqueueWrite(async () => {
    try {
      await clearBrokenOriginalAfterQuarantine();
      await clearOutboxForNewMatch();
      await idbPut(STORE_KV, fresh, KV_MATCH_STATE);
    } catch {
      persistAllowed = false;
      setWriteError("Nollställningen misslyckades. Inget sparas förrän sidan laddas om.");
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
  writeError = null;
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
