/** IndexedDB för matchläge, migreringsflaggor och utkorgen. */

export const DB_NAME = "ovr-touch";
export const DB_VERSION = 2;

export const STORE_KV = "kv";
export const STORE_OUTBOX = "outbox";
export const STORE_META = "meta";
export const STORE_QUARANTINE = "quarantine";

export const KV_MATCH_STATE = "matchState";
export const KV_MIGRATION_STAGING = "migrationStaging";
export const META_MIGRATED = "migratedFromLocalStorage";
export const META_MIGRATION_VERIFIED = "migrationVerified";
export const META_PROTOCOL_SIGNED = "protocolSigned";
export const META_PROTOCOL_CONFIRMED = "protocolConfirmed";
export const META_MATCH_CREATED_AT = "matchCreatedAt";
export const META_MATCH_READY_AT = "matchReadyAt";
export const META_FIRST_CLOCK_START_AT = "firstClockStartAt";
export const META_HUB_MATCH_START_MS = "hubMatchStartMs";
export const META_SIGNED_SUBMITTED_AT_MS = "signedAndSubmittedAtMs";

let dbPromise: Promise<IDBDatabase> | null = null;

function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB-begäran misslyckades"));
  });
}

export function transactionDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB-transaktion misslyckades"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB-transaktion avbröts"));
  });
}

export function openOvrDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
      if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
        const outbox = db.createObjectStore(STORE_OUTBOX, { keyPath: "id" });
        outbox.createIndex("status", "status", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META);
      }
      if (!db.objectStoreNames.contains(STORE_QUARANTINE)) {
        db.createObjectStore(STORE_QUARANTINE, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error("Kunde inte öppna IndexedDB"));
    };
  });
  return dbPromise;
}

export async function idbGet<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
  const db = await openOvrDb();
  const tx = db.transaction(storeName, "readonly");
  const value = await requestToPromise(tx.objectStore(storeName).get(key));
  await transactionDone(tx);
  return value as T | undefined;
}

export async function idbPut(storeName: string, value: unknown, key?: IDBValidKey): Promise<void> {
  const db = await openOvrDb();
  const tx = db.transaction(storeName, "readwrite");
  if (key === undefined) {
    tx.objectStore(storeName).put(value);
  } else {
    tx.objectStore(storeName).put(value, key);
  }
  await transactionDone(tx);
}

export async function idbDelete(storeName: string, key: IDBValidKey): Promise<void> {
  const db = await openOvrDb();
  const tx = db.transaction(storeName, "readwrite");
  tx.objectStore(storeName).delete(key);
  await transactionDone(tx);
}

export async function idbGetAll<T>(storeName: string): Promise<T[]> {
  const db = await openOvrDb();
  const tx = db.transaction(storeName, "readonly");
  const values = await requestToPromise(tx.objectStore(storeName).getAll());
  await transactionDone(tx);
  return values as T[];
}

export async function idbClear(storeName: string): Promise<void> {
  const db = await openOvrDb();
  const tx = db.transaction(storeName, "readwrite");
  tx.objectStore(storeName).clear();
  await transactionDone(tx);
}

/** Stänger och raderar databasen. Används av tester och vid demoåterställning. */
export async function resetOvrDb(): Promise<void> {
  if (dbPromise) {
    try {
      const db = await dbPromise;
      db.close();
    } catch {
      // Databasen var inte öppen.
    }
    dbPromise = null;
  }
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error("Kunde inte radera IndexedDB"));
    request.onblocked = () => resolve();
  });
}
