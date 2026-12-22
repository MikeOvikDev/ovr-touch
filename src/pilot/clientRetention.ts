import { STORAGE_KEY } from "../demoData";
import {
  STORE_KV,
  STORE_META,
  STORE_OUTBOX,
  STORE_QUARANTINE,
  idbClear,
  idbGetAll,
  KV_MATCH_STATE,
  idbDelete,
} from "../idb";
import { clientMustPurge, type ClientRetentionInput } from "../domain/retention";

export const DETAIL_POSITIONS_KEY = STORAGE_KEY + "_detail_positions";
export const ROLE_TICKET_KEY = STORAGE_KEY + "_role_ticket";
export const SPEAKER_QUEUE_KEY = STORAGE_KEY + "_speaker_queue";

export interface ClientStoresSnapshot {
  localStorageKeys: string[];
  outboxCount: number;
  kvCount: number;
  quarantineCount: number;
  metaCount: number;
}

export async function snapshotClientStores(): Promise<ClientStoresSnapshot> {
  const localStorageKeys: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key) localStorageKeys.push(key);
  }
  return {
    localStorageKeys,
    outboxCount: (await idbGetAll(STORE_OUTBOX)).length,
    kvCount: (await idbGetAll(STORE_KV)).length,
    quarantineCount: (await idbGetAll(STORE_QUARANTINE)).length,
    metaCount: (await idbGetAll(STORE_META)).length,
  };
}

/** Tömmer outbox, speakerkö, karantän, matchläge, detaljpositioner och rollbiljett. */
export async function purgeClientMatchStores(): Promise<void> {
  await idbClear(STORE_OUTBOX);
  await idbClear(STORE_QUARANTINE);
  await idbDelete(STORE_KV, KV_MATCH_STATE);
  await idbClear(STORE_META);
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(DETAIL_POSITIONS_KEY);
  localStorage.removeItem(ROLE_TICKET_KEY);
  localStorage.removeItem(SPEAKER_QUEUE_KEY);
}

export async function runClientRetention(input: ClientRetentionInput): Promise<boolean> {
  if (!clientMustPurge(input)) return false;
  await purgeClientMatchStores();
  return true;
}

export async function clientStoresAreEmpty(): Promise<boolean> {
  const snap = await snapshotClientStores();
  const leftover = snap.localStorageKeys.filter(
    (key) =>
      key === STORAGE_KEY ||
      key === DETAIL_POSITIONS_KEY ||
      key === ROLE_TICKET_KEY ||
      key === SPEAKER_QUEUE_KEY
  );
  return leftover.length === 0 && snap.outboxCount === 0 && snap.quarantineCount === 0;
}
