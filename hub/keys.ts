import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export interface KeyBinding {
  hardwareBound: boolean;
}

/**
 * Hårdvarubindning avgörs bara av om TPM-enheten finns.
 * Ingen flagga, miljövariabel eller inställning kan göra en mjukvarunyckel hårdvarubunden.
 */
export function detectKeyBinding(): KeyBinding {
  return { hardwareBound: existsSync("/dev/tpm0") || existsSync("/dev/tpmrm0") };
}

export class MatchKeyStore {
  readonly dataDir: string;
  readonly wrappingKeyPath: string;

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    this.wrappingKeyPath = join(dataDir, "hub-wrapping.key");
    mkdirSync(dataDir, { recursive: true });
    if (!existsSync(this.wrappingKeyPath)) {
      writeFileSync(this.wrappingKeyPath, randomBytes(32), { mode: 0o600 });
    }
  }

  wrappingKey(): Buffer {
    return readFileSync(this.wrappingKeyPath);
  }

  wrappedPath(matchId: string): string {
    return join(this.dataDir, matchId + ".key");
  }

  createMatchKey(matchId: string): Buffer {
    const key = randomBytes(32);
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.wrappingKey(), iv);
    const enc = Buffer.concat([cipher.update(key), cipher.final()]);
    const tag = cipher.getAuthTag();
    writeFileSync(this.wrappedPath(matchId), Buffer.concat([iv, tag, enc]), { mode: 0o600 });
    return key;
  }

  unwrapMatchKey(matchId: string): Buffer {
    const raw = readFileSync(this.wrappedPath(matchId));
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const enc = raw.subarray(28);
    const decipher = createDecipheriv("aes-256-gcm", this.wrappingKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]);
  }

  destroyMatchKey(matchId: string): void {
    const path = this.wrappedPath(matchId);
    if (existsSync(path)) unlinkSync(path);
  }
}
