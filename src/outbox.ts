import {
  META_PROTOCOL_CONFIRMED,
  META_PROTOCOL_SIGNED,
  STORE_META,
  STORE_OUTBOX,
  idbClear,
  idbGet,
  idbGetAll,
  idbPut,
} from "./idb";
import type { MatchEvent } from "./matchLogic";
import type { SyncTransport } from "./syncTransport";

export type OutboxStatus = "pending" | "synced" | "voided";

export interface OutboxRecord {
  id: string;
  event: MatchEvent;
  status: OutboxStatus;
  enqueuedAt: number;
  ackedAt?: number;
}

export interface ProtocolSeal {
  signed: boolean;
  confirmed: boolean;
}

export async function listOutbox(): Promise<OutboxRecord[]> {
  const rows = await idbGetAll<OutboxRecord>(STORE_OUTBOX);
  return rows.sort((a, b) => a.enqueuedAt - b.enqueuedAt || a.id.localeCompare(b.id));
}

export async function getOutboxRecord(id: string): Promise<OutboxRecord | undefined> {
  return idbGet<OutboxRecord>(STORE_OUTBOX, id);
}

export async function enqueueEvent(event: MatchEvent, now: number = Date.now()): Promise<OutboxRecord> {
  const existing = await getOutboxRecord(event.id);
  if (existing) return existing;
  const record: OutboxRecord = {
    id: event.id,
    event,
    status: event.synced ? "synced" : "pending",
    enqueuedAt: now,
    ackedAt: event.synced ? now : undefined,
  };
  await idbPut(STORE_OUTBOX, record);
  return record;
}

/**
 * ACK markerar händelsen som synkad. Posten ligger kvar i kön (D1).
 */
export async function markAcked(eventIds: string[], now: number = Date.now()): Promise<void> {
  for (const id of eventIds) {
    const current = await getOutboxRecord(id);
    if (!current || current.status === "voided") continue;
    const next: OutboxRecord = {
      ...current,
      status: "synced",
      ackedAt: current.ackedAt ?? now,
      event: { ...current.event, synced: true },
    };
    await idbPut(STORE_OUTBOX, next);
  }
}

export async function markVoided(eventId: string): Promise<void> {
  const current = await getOutboxRecord(eventId);
  if (!current) return;
  await idbPut(STORE_OUTBOX, { ...current, status: "voided" });
}

export async function readProtocolSeal(): Promise<ProtocolSeal> {
  const signed = (await idbGet<boolean>(STORE_META, META_PROTOCOL_SIGNED)) === true;
  const confirmed = (await idbGet<boolean>(STORE_META, META_PROTOCOL_CONFIRMED)) === true;
  return { signed, confirmed };
}

export async function writeProtocolSeal(seal: ProtocolSeal): Promise<void> {
  await idbPut(STORE_META, seal.signed, META_PROTOCOL_SIGNED);
  await idbPut(STORE_META, seal.confirmed, META_PROTOCOL_CONFIRMED);
}

export function canPurgeOutbox(seal: ProtocolSeal): boolean {
  return seal.signed && seal.confirmed;
}

/**
 * Gallringsregel D1: kön töms först när protokollet är signerat och bekräftat.
 * ACK räcker inte.
 */
export async function purgeOutboxIfAllowed(seal?: ProtocolSeal): Promise<boolean> {
  const current = seal ?? (await readProtocolSeal());
  if (!canPurgeOutbox(current)) return false;
  await idbClear(STORE_OUTBOX);
  return true;
}

export async function applyProtocolSeal(seal: ProtocolSeal): Promise<boolean> {
  await writeProtocolSeal(seal);
  return purgeOutboxIfAllowed(seal);
}

export async function clearOutboxForNewMatch(): Promise<void> {
  await idbClear(STORE_OUTBOX);
  await writeProtocolSeal({ signed: false, confirmed: false });
}

/**
 * Håller utkorgen i fas med protokollets händelser.
 * Nya id läggs till. Borttagna händelser märks voided och ligger kvar till D1-gallring.
 * Om protokollet redan är signerat och bekräftat skrivs kön inte tillbaka.
 */
export async function reconcileOutboxWithEvents(events: MatchEvent[], seal: ProtocolSeal): Promise<void> {
  if (canPurgeOutbox(seal)) {
    await applyProtocolSeal(seal);
    return;
  }
  await writeProtocolSeal(seal);
  const existing = await listOutbox();
  const byId = new Map(existing.map((row) => [row.id, row]));
  const liveIds = new Set(events.map((event) => event.id));
  const now = Date.now();

  for (const event of events) {
    const prev = byId.get(event.id);
    if (!prev) {
      await enqueueEvent(event, now);
      continue;
    }
    const acked = prev.status === "synced" || event.synced;
    const next: OutboxRecord = {
      ...prev,
      event: { ...event, synced: acked ? true : event.synced },
      status: prev.status === "voided" ? "voided" : acked ? "synced" : "pending",
      ackedAt: acked ? prev.ackedAt ?? now : prev.ackedAt,
    };
    await idbPut(STORE_OUTBOX, next);
  }

  for (const row of existing) {
    if (!liveIds.has(row.id) && row.status !== "voided") {
      await markVoided(row.id);
    }
  }
}

let flushInFlight: Promise<OutboxRecord[]> | null = null;

async function flushOutboxOnce(transport: SyncTransport): Promise<OutboxRecord[]> {
  const pending = (await listOutbox()).filter((row) => row.status === "pending");
  if (pending.length === 0) return listOutbox();
  const acks = await transport.send(pending.map((row) => row.event));
  const accepted = acks.filter((ack) => ack.accepted).map((ack) => ack.eventId);
  await markAcked(accepted);
  return listOutbox();
}

/** Skickar väntande händelser. ACK markerar synkad men tömmer inte kön. */
export async function flushOutbox(transport: SyncTransport): Promise<OutboxRecord[]> {
  if (flushInFlight) return flushInFlight;
  flushInFlight = flushOutboxOnce(transport).finally(() => {
    flushInFlight = null;
  });
  return flushInFlight;
}
