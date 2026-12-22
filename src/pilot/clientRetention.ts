import { STORAGE_KEY } from "../demoData";
import {
  STORE_KV,
  STORE_META,
  STORE_OUTBOX,
  STORE_QUARANTINE,
  idbClear,
  idbGet,
  idbGetAll,
  idbPut,
  KV_MATCH_STATE,
  idbDelete,
  META_FIRST_CLOCK_START_AT,
  META_HUB_MATCH_START_MS,
  META_MATCH_CREATED_AT,
  META_MATCH_READY_AT,
  META_SIGNED_SUBMITTED_AT_MS,
} from "../idb";
import { clientMustPurge, type ClientRetentionInput } from "../domain/retention";
import { clearHubOutbox } from "./hubOutbox";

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
  localStorage.removeItem("ovr_touch_ready_for_start");
  await clearHubOutbox();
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
  const matchState = await idbGet(STORE_KV, KV_MATCH_STATE);
  return (
    leftover.length === 0 &&
    snap.outboxCount === 0 &&
    snap.quarantineCount === 0 &&
    matchState === undefined &&
    snap.metaCount === 0
  );
}

export async function ensureMatchCreatedAt(nowMs: number): Promise<number> {
  const existing = await idbGet<number>(STORE_META, META_MATCH_CREATED_AT);
  if (typeof existing === "number") return existing;
  await idbPut(STORE_META, nowMs, META_MATCH_CREATED_AT);
  return nowMs;
}

export async function readClientRetentionInput(nowMs: number): Promise<ClientRetentionInput> {
  const createdAtMs = await ensureMatchCreatedAt(nowMs);
  const readyAt = await idbGet<number>(STORE_META, META_MATCH_READY_AT);
  const firstStart = await idbGet<number>(STORE_META, META_FIRST_CLOCK_START_AT);
  const hubStart = await idbGet<number>(STORE_META, META_HUB_MATCH_START_MS);
  const submitted = await idbGet<number>(STORE_META, META_SIGNED_SUBMITTED_AT_MS);
  const clientStart =
    typeof firstStart === "number" ? firstStart : typeof readyAt === "number" ? readyAt : createdAtMs;
  return {
    nowMs,
    clientMatchStartMs: clientStart,
    hubMatchStartMs: typeof hubStart === "number" ? hubStart : null,
    signedAndSubmittedAtMs: typeof submitted === "number" ? submitted : null,
    signedPurgeSignal: false,
  };
}

export async function runClientRetentionOnStartup(nowMs: number): Promise<boolean> {
  const input = await readClientRetentionInput(nowMs);
  return runClientRetention(input);
}
