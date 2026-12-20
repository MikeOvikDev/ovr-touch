import { STORE_QUARANTINE, idbGet, idbGetAll, idbPut } from "./idb";
import { uuidv7 } from "./uuidv7";

export interface QuarantineRecord {
  id: string;
  source: "localStorage" | "indexeddb";
  key: string;
  raw: string;
  reason: string;
  quarantinedAt: number;
}

export async function listQuarantine(): Promise<QuarantineRecord[]> {
  const rows = await idbGetAll<QuarantineRecord>(STORE_QUARANTINE);
  return rows.sort((a, b) => a.quarantinedAt - b.quarantinedAt || a.id.localeCompare(b.id));
}

export async function findQuarantineByRaw(source: QuarantineRecord["source"], raw: string): Promise<QuarantineRecord | undefined> {
  const rows = await listQuarantine();
  return rows.find((row) => row.source === source && row.raw === raw);
}

/**
 * Sparar originalposten i karantän och läser tillbaka den.
 * Originalet i källan raderas inte här.
 */
export async function quarantineRaw(input: {
  source: QuarantineRecord["source"];
  key: string;
  raw: string;
  reason: string;
}): Promise<QuarantineRecord> {
  const existing = await findQuarantineByRaw(input.source, input.raw);
  if (existing) return existing;

  const record: QuarantineRecord = {
    id: uuidv7(),
    source: input.source,
    key: input.key,
    raw: input.raw,
    reason: input.reason,
    quarantinedAt: Date.now(),
  };
  await idbPut(STORE_QUARANTINE, record);
  const readBack = await idbGet<QuarantineRecord>(STORE_QUARANTINE, record.id);
  if (!readBack || readBack.raw !== input.raw || readBack.reason !== input.reason) {
    throw new Error("Karantänskrivningen kunde inte verifieras");
  }
  return readBack;
}
