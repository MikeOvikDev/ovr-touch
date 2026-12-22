/**
 * UUIDv7 enligt RFC 9562.
 * 48 bitar unix-tid i millisekunder, version 7, variant 10 och slump/sekvens.
 * Används som händelse-id i stället för tidsstämpel plus slump.
 */

const UUID_V7_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let lastMs = 0;
let sequence = 0;

function randomNibble12(): number {
  const buf = new Uint16Array(1);
  crypto.getRandomValues(buf);
  return (buf[0] ?? 0) & 0x0fff;
}

function hex(bytes: Uint8Array): string {
  let out = "";
  for (const b of bytes) {
    out += b.toString(16).padStart(2, "0");
  }
  return out;
}

export function isUuidV7(value: string): boolean {
  return UUID_V7_PATTERN.test(value);
}

/** Skapar ett nytt UUIDv7. Samma millisekund får stigande sekvens så id blir unika. */
export function uuidv7(nowMs: number = Date.now()): string {
  let ms = nowMs;
  if (ms === lastMs) {
    sequence = (sequence + 1) & 0x0fff;
    if (sequence === 0) {
      ms += 1;
    }
  } else if (ms > lastMs) {
    sequence = randomNibble12();
  } else {
    // Klockan gick bakåt: behåll monoton tid så id fortfarande går att sortera.
    ms = lastMs;
    sequence = (sequence + 1) & 0x0fff;
    if (sequence === 0) ms += 1;
  }
  lastMs = ms;

  const bytes = new Uint8Array(16);
  const ts = BigInt(ms);
  bytes[0] = Number((ts >> 40n) & 0xffn);
  bytes[1] = Number((ts >> 32n) & 0xffn);
  bytes[2] = Number((ts >> 24n) & 0xffn);
  bytes[3] = Number((ts >> 16n) & 0xffn);
  bytes[4] = Number((ts >> 8n) & 0xffn);
  bytes[5] = Number(ts & 0xffn);
  bytes[6] = 0x70 | ((sequence >> 8) & 0x0f);
  bytes[7] = sequence & 0xff;

  const rand = new Uint8Array(8);
  crypto.getRandomValues(rand);
  bytes[8] = 0x80 | ((rand[0] ?? 0) & 0x3f);
  bytes[9] = rand[1] ?? 0;
  bytes[10] = rand[2] ?? 0;
  bytes[11] = rand[3] ?? 0;
  bytes[12] = rand[4] ?? 0;
  bytes[13] = rand[5] ?? 0;
  bytes[14] = rand[6] ?? 0;
  bytes[15] = rand[7] ?? 0;

  const h = hex(bytes);
  return h.slice(0, 8) + "-" + h.slice(8, 12) + "-" + h.slice(12, 16) + "-" + h.slice(16, 20) + "-" + h.slice(20);
}
