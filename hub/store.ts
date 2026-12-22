import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createMatch, type CreateMatchRequest } from "../src/domain/createMatch.ts";
import type { MatchMeta, PilotEvent } from "../src/domain/events.ts";
import { projectMatch } from "../src/domain/projection.ts";
import { seriesRulesFor } from "../src/domain/seriesRules.ts";
import { validateEvent, type ValidationContext } from "../src/domain/validate.ts";
import type { PilotRole } from "../src/domain/roles.ts";
import { canonicalJson } from "./canonical.ts";
import { eventHash, genesisHash } from "./hashChain.ts";
import { detectKeyBinding, MatchKeyStore } from "./keys.ts";
import { assertSafeMatchId, isSafeMatchId } from "./matchId.ts";

export interface StoredEvent extends PilotEvent {
  hubSeq: number;
  prev_hash: string;
  hash: string;
}

export interface HubSession {
  matchId: string;
  role: PilotRole;
  pseudonym: string;
  deviceId: string;
  lastHeartbeatMs: number;
}

function encryptJson(key: Buffer, value: unknown): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), enc]).toString("base64");
}

function decryptJson<T>(key: Buffer, packed: string): T {
  const raw = Buffer.from(packed, "base64");
  const iv = raw.subarray(0, 12);
  const tag = raw.subarray(12, 28);
  const enc = raw.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(enc), decipher.final()]).toString("utf8")) as T;
}

export class HubStore {
  readonly dataDir: string;
  readonly keys: MatchKeyStore;
  readonly securityDb: DatabaseSync;
  readonly sessions = new Map<string, HubSession>();

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    mkdirSync(join(dataDir, "matches"), { recursive: true });
    mkdirSync(join(dataDir, "tmp"), { recursive: true });
    this.keys = new MatchKeyStore(dataDir);
    this.securityDb = new DatabaseSync(join(dataDir, "security.sqlite"));
    this.securityDb.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA temp_store=MEMORY;");
    this.securityDb.exec(`
      CREATE TABLE IF NOT EXISTS security_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at TEXT NOT NULL,
        match_id TEXT NOT NULL,
        role TEXT NOT NULL,
        pseudonym TEXT NOT NULL
      );
    `);
  }

  matchDbPath(matchId: string): string {
    return join(this.dataDir, "matches", assertSafeMatchId(matchId) + ".db");
  }

  matchExists(matchId: string): boolean {
    return isSafeMatchId(matchId) && existsSync(this.matchDbPath(matchId)) && existsSync(this.keys.wrappedPath(matchId));
  }

  openMatchDb(matchId: string): DatabaseSync {
    const db = new DatabaseSync(this.matchDbPath(matchId));
    db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA temp_store=MEMORY;");
    return db;
  }

  listMatchIds(): string[] {
    const dir = join(this.dataDir, "matches");
    if (!existsSync(dir)) return [];
    return readdirSync(dir)
      .filter((name) => name.endsWith(".db"))
      .map((name) => name.slice(0, -3))
      .filter((id) => isSafeMatchId(id));
  }

  createMatch(request: CreateMatchRequest, createdAt: string, clockInput: "simulated" | "manual" = "simulated"): ReturnType<typeof createMatch> {
    assertSafeMatchId(request.matchId);
    const binding = detectKeyBinding();
    const created = createMatch(request, binding);
    if (!created.ok) return created;
    const key = this.keys.createMatchKey(request.matchId);
    const meta: MatchMeta = {
      matchId: request.matchId,
      rulesVersion: request.rulesVersion,
      dataMode: request.dataMode,
      createdAt,
      homeName: request.homeName,
      awayName: request.awayName,
      clockInput,
      settingsOk: true,
      officialsOk: true,
      sidesOk: true,
    };
    const matchDb = this.openMatchDb(request.matchId);
    matchDb.exec(`
      CREATE TABLE meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
      CREATE TABLE events (
        hub_seq INTEGER PRIMARY KEY,
        event_id TEXT UNIQUE NOT NULL,
        payload_enc TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        hash TEXT NOT NULL
      );
    `);
    matchDb.prepare("INSERT INTO meta (k, v) VALUES (?, ?)").run("meta_enc", encryptJson(key, meta));
    matchDb.prepare("INSERT INTO meta (k, v) VALUES (?, ?)").run("created_at", createdAt);
    matchDb.prepare("INSERT INTO meta (k, v) VALUES (?, ?)").run("last_hash", genesisHash(request.matchId));
    matchDb.prepare("INSERT INTO meta (k, v) VALUES (?, ?)").run("signed_submitted_at", "");
    matchDb.close();
    return created;
  }

  readMeta(matchId: string): MatchMeta {
    if (!this.matchExists(matchId)) throw new Error("MATCH_NOT_FOUND");
    const db = this.openMatchDb(matchId);
    const row = db.prepare("SELECT v FROM meta WHERE k = ?").get("meta_enc") as { v: string } | undefined;
    db.close();
    if (!row) throw new Error("MATCH_NOT_FOUND");
    return decryptJson<MatchMeta>(this.keys.unwrapMatchKey(matchId), row.v);
  }

  readEvents(matchId: string): StoredEvent[] {
    if (!this.matchExists(matchId)) throw new Error("MATCH_NOT_FOUND");
    const key = this.keys.unwrapMatchKey(matchId);
    const db = this.openMatchDb(matchId);
    const rows = db
      .prepare("SELECT payload_enc, prev_hash, hash, hub_seq FROM events ORDER BY hub_seq ASC")
      .all() as Array<{ payload_enc: string; prev_hash: string; hash: string; hub_seq: number }>;
    db.close();
    return rows.map((row) => {
      const event = decryptJson<PilotEvent>(key, row.payload_enc);
      return { ...event, hubSeq: row.hub_seq, prev_hash: row.prev_hash, hash: row.hash };
    });
  }

  speakerActive(matchId: string, nowMs: number): boolean {
    for (const session of this.sessions.values()) {
      if (session.matchId === matchId && session.role === "speaker" && nowMs - session.lastHeartbeatMs <= 60_000) {
        return true;
      }
    }
    return false;
  }

  appendEvent(
    event: PilotEvent,
    session: HubSession,
    nowMs: number
  ): { ok: true; event: StoredEvent } | { ok: false; code: string; message: string } {
    if (!isSafeMatchId(event.matchId) || event.matchId !== session.matchId) {
      return { ok: false, code: "ERR_MATCH", message: "Händelsen hör inte till sessionens match." };
    }
    if (!this.matchExists(event.matchId)) {
      return { ok: false, code: "MATCH_NOT_FOUND", message: "Matchen finns inte." };
    }

    const key = this.keys.unwrapMatchKey(event.matchId);
    const db = this.openMatchDb(event.matchId);
    try {
      const existing = db
        .prepare("SELECT payload_enc, hub_seq, prev_hash, hash FROM events WHERE event_id = ?")
        .get(event.id) as { payload_enc: string; hub_seq: number; prev_hash: string; hash: string } | undefined;
      if (existing) {
        const stored = decryptJson<PilotEvent>(key, existing.payload_enc);
        const left = { ...stored, hubSeq: undefined, unverifiedRole: undefined };
        const right = { ...event, hubSeq: undefined, unverifiedRole: undefined };
        if (canonicalJson(left) !== canonicalJson(right)) {
          this.writeSecurity(event.matchId, session.role, session.pseudonym, nowMs);
          return { ok: false, code: "ERR_EVENT_CONFLICT", message: "Samma event_id med annan payload." };
        }
        return {
          ok: true,
          event: { ...stored, hubSeq: existing.hub_seq, prev_hash: existing.prev_hash, hash: existing.hash },
        };
      }

      const meta = this.readMeta(event.matchId);
      const log = this.readEvents(event.matchId);
      const rules = seriesRulesFor(meta.rulesVersion);
      const projection = projectMatch(log, rules, meta);
      const ctx: ValidationContext = {
        projection,
        sessionRole: session.role,
        sessionPseudonym: session.pseudonym,
        nowMonotonicMs: nowMs,
        speakerSessionActive: this.speakerActive(event.matchId, nowMs),
        recoveryPending: projection.recoveryPending,
        meta,
      };
      const valid = validateEvent(event, ctx);
      if (!valid.ok) {
        this.writeSecurity(event.matchId, session.role, session.pseudonym, nowMs);
        return valid;
      }

      const hubSeq = (log.at(-1)?.hubSeq ?? 0) + 1;
      const prev = (db.prepare("SELECT v FROM meta WHERE k = ?").get("last_hash") as { v: string }).v;
      const storedEvent: PilotEvent = { ...event, hubSeq, unverifiedRole: true };
      const hash = eventHash(prev, storedEvent);
      db.exec("BEGIN");
      try {
        db.prepare("INSERT INTO events (hub_seq, event_id, payload_enc, prev_hash, hash) VALUES (?, ?, ?, ?, ?)").run(
          hubSeq,
          event.id,
          encryptJson(key, storedEvent),
          prev,
          hash
        );
        db.prepare("UPDATE meta SET v = ? WHERE k = ?").run(hash, "last_hash");
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }

      if (event.type === "speaker_ack" && event.actorRole === "ovr" && event.onBehalfOf === "speaker") {
        this.writeSecurity(event.matchId, "ovr", event.actorPseudonym, nowMs);
      }

      return { ok: true, event: { ...storedEvent, hubSeq, prev_hash: prev, hash } };
    } finally {
      db.close();
    }
  }

  writeSecurity(matchId: string, role: string, pseudonym: string, nowMs: number): void {
    this.securityDb
      .prepare("INSERT INTO security_log (at, match_id, role, pseudonym) VALUES (?, ?, ?, ?)")
      .run(new Date(nowMs).toISOString(), matchId, role, pseudonym);
  }

  markSubmitted(matchId: string, at: string): void {
    if (!this.matchExists(matchId)) throw new Error("MATCH_NOT_FOUND");
    const db = this.openMatchDb(matchId);
    db.prepare("UPDATE meta SET v = ? WHERE k = ?").run(at, "signed_submitted_at");
    db.close();
  }

  submittedAt(matchId: string): string | null {
    const db = this.openMatchDb(matchId);
    const row = db.prepare("SELECT v FROM meta WHERE k = ?").get("signed_submitted_at") as { v: string } | undefined;
    db.close();
    return row?.v ? row.v : null;
  }

  purgeMatch(matchId: string): void {
    const path = this.matchDbPath(matchId);
    if (existsSync(path)) {
      const matchDb = new DatabaseSync(path);
      matchDb.exec("PRAGMA temp_store=MEMORY; PRAGMA wal_checkpoint(TRUNCATE);");
      matchDb.close();
      for (const suffix of ["", "-wal", "-shm"]) {
        const file = path + suffix;
        if (existsSync(file)) unlinkSync(file);
      }
    }
    this.keys.destroyMatchKey(matchId);
  }

  refuseMigrateIfMatchesExist(): { ok: true } | { ok: false; reason: string } {
    if (this.listMatchIds().length > 0) {
      return { ok: false, reason: "Migrering vägras så länge någon matchfil finns." };
    }
    return { ok: true };
  }

  tryDecryptWithoutKey(matchId: string): boolean {
    const path = this.matchDbPath(matchId);
    if (!existsSync(path)) return false;
    try {
      this.keys.unwrapMatchKey(matchId);
      this.readEvents(matchId);
      return true;
    } catch {
      return false;
    }
  }
}
