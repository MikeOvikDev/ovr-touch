import type { PilotEvent } from "../domain/events";

const DB_NAME = "ovr-touch-hub";
const STORE = "outbox";

export interface HubOutboxRecord {
  id: string;
  matchId: string;
  event: PilotEvent;
  status: "pending" | "synced" | "rejected";
  rejectCode?: string;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB"));
  });
}

export async function enqueueHubEvent(event: PilotEvent): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).put({ id: event.id, matchId: event.matchId, event, status: "pending" } satisfies HubOutboxRecord);
  await done(tx);
  db.close();
}

export async function markHubEventSynced(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  const current = await new Promise<HubOutboxRecord | undefined>((resolve, reject) => {
    const request = store.get(id);
    request.onsuccess = () => resolve(request.result as HubOutboxRecord | undefined);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });
  if (current) store.put({ ...current, status: "synced" });
  await done(tx);
  db.close();
}

export async function markHubEventRejected(id: string, code: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  const store = tx.objectStore(STORE);
  const current = await new Promise<HubOutboxRecord | undefined>((resolve, reject) => {
    const request = store.get(id);
    request.onsuccess = () => resolve(request.result as HubOutboxRecord | undefined);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });
  if (current) store.put({ ...current, status: "rejected", rejectCode: code });
  await done(tx);
  db.close();
}

export async function pendingHubEvents(matchId: string): Promise<PilotEvent[]> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readonly");
  const rows = await new Promise<HubOutboxRecord[]>((resolve, reject) => {
    const request = tx.objectStore(STORE).getAll();
    request.onsuccess = () => resolve(request.result as HubOutboxRecord[]);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB"));
  });
  await done(tx);
  db.close();
  return rows.filter((row) => row.status === "pending" && row.event.matchId === matchId).map((row) => row.event);
}

export async function clearHubOutbox(): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE, "readwrite");
  tx.objectStore(STORE).clear();
  await done(tx);
  db.close();
}
