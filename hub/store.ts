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
import { eventHash, genesisHash } from "./hashChain.ts";
import { detectKeyBinding, MatchKeyStore } from "./keys.ts";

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
  readonly db: DatabaseSync;
  readonly sessions = new Map<string, HubSession>();

  constructor(dataDir: string) {
    this.dataDir = dataDir;
    mkdirSync(join(dataDir, "matches"), { recursive: true });
    this.keys = new MatchKeyStore(dataDir);
    this.db = new DatabaseSync(join(dataDir, "hub.sqlite"));
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;");
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS matches (
        match_id TEXT PRIMARY KEY,
        meta_enc TEXT NOT NULL,
        created_at TEXT NOT NULL,
        signed_submitted_at TEXT,
        last_hash TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS events (
        match_id TEXT NOT NULL,
        event_id TEXT NOT NULL,
        hub_seq INTEGER NOT NULL,
        payload_enc TEXT NOT NULL,
        prev_hash TEXT NOT NULL,
        hash TEXT NOT NULL,
        PRIMARY KEY (match_id, event_id)
      );
      CREATE TABLE IF NOT EXISTS security_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        at TEXT NOT NULL,
        match_id TEXT NOT NULL,
        role TEXT NOT NULL,
        pseudonym TEXT NOT NULL,
        announcement_key TEXT
      );
    `);
  }

  matchDbPath(matchId: string): string {
    return join(this.dataDir, "matches", matchId + ".db");
  }

  listMatchIds(): string[] {
    const rows = this.db.prepare("SELECT match_id FROM matches").all() as Array<{ match_id: string }>;
    return rows.map((row) => row.match_id);
  }

  createMatch(request: CreateMatchRequest, createdAt: string): ReturnType<typeof createMatch> {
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
      clockInput: "simulated",
      settingsOk: true,
      officialsOk: true,
      sidesOk: true,
    };
    this.db
      .prepare("INSERT INTO matches (match_id, meta_enc, created_at, last_hash) VALUES (?, ?, ?, ?)")
      .run(request.matchId, encryptJson(key, meta), createdAt, genesisHash(request.matchId));
    const matchDb = new DatabaseSync(this.matchDbPath(request.matchId));
    matchDb.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;");
    matchDb.exec("CREATE TABLE events (hub_seq INTEGER PRIMARY KEY, event_id TEXT UNIQUE, payload_enc TEXT NOT NULL);");
    matchDb.close();
    return created;
  }

  readMeta(matchId: string): MatchMeta {
    const row = this.db.prepare("SELECT meta_enc FROM matches WHERE match_id = ?").get(matchId) as
      | { meta_enc: string }
      | undefined;
    if (!row) throw new Error("MATCH_NOT_FOUND");
    return decryptJson<MatchMeta>(this.keys.unwrapMatchKey(matchId), row.meta_enc);
  }

  readEvents(matchId: string): StoredEvent[] {
    const key = this.keys.unwrapMatchKey(matchId);
    const rows = this.db
      .prepare("SELECT payload_enc, prev_hash, hash, hub_seq FROM events WHERE match_id = ? ORDER BY hub_seq ASC")
      .all(matchId) as Array<{ payload_enc: string; prev_hash: string; hash: string; hub_seq: number }>;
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
    const existing = this.db
      .prepare("SELECT payload_enc, hub_seq, prev_hash, hash FROM events WHERE match_id = ? AND event_id = ?")
      .get(event.matchId, event.id) as
      | { payload_enc: string; hub_seq: number; prev_hash: string; hash: string }
      | undefined;
    const key = this.keys.unwrapMatchKey(event.matchId);
    if (existing) {
      const stored = decryptJson<PilotEvent>(key, existing.payload_enc);
      const same = JSON.stringify({ ...stored, hubSeq: undefined }) === JSON.stringify({ ...event, hubSeq: undefined });
      if (!same) {
        this.writeSecurity(event.matchId, session.role, session.pseudonym, null, nowMs);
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
      this.writeSecurity(event.matchId, session.role, session.pseudonym, event.announcementKey ?? null, nowMs);
      return valid;
    }

    const hubSeq = (log.at(-1)?.hubSeq ?? 0) + 1;
    const prev =
      (this.db.prepare("SELECT last_hash FROM matches WHERE match_id = ?").get(event.matchId) as { last_hash: string })
        .last_hash;
    const storedEvent: PilotEvent = { ...event, hubSeq };
    const hash = eventHash(prev, storedEvent);
    this.db
      .prepare(
        "INSERT INTO events (match_id, event_id, hub_seq, payload_enc, prev_hash, hash) VALUES (?, ?, ?, ?, ?, ?)"
      )
      .run(event.matchId, event.id, hubSeq, encryptJson(key, storedEvent), prev, hash);
    this.db.prepare("UPDATE matches SET last_hash = ? WHERE match_id = ?").run(hash, event.matchId);

    if (event.type === "speaker_ack" && event.actorRole === "ovr" && event.onBehalfOf === "speaker") {
      this.writeSecurity(event.matchId, "ovr", event.actorPseudonym, event.announcementKey ?? null, nowMs);
    }

    return { ok: true, event: { ...storedEvent, hubSeq, prev_hash: prev, hash } };
  }

  writeSecurity(matchId: string, role: string, pseudonym: string, announcementKey: string | null, nowMs: number): void {
    this.db
      .prepare("INSERT INTO security_log (at, match_id, role, pseudonym, announcement_key) VALUES (?, ?, ?, ?, ?)")
      .run(new Date(nowMs).toISOString(), matchId, role, pseudonym, announcementKey);
  }

  markSubmitted(matchId: string, at: string): void {
    this.db.prepare("UPDATE matches SET signed_submitted_at = ? WHERE match_id = ?").run(at, matchId);
  }

  purgeMatch(matchId: string): void {
    const path = this.matchDbPath(matchId);
    if (existsSync(path)) {
      const matchDb = new DatabaseSync(path);
      matchDb.exec("PRAGMA wal_checkpoint(TRUNCATE);");
      matchDb.close();
      for (const suffix of ["", "-wal", "-shm"]) {
        const file = path + suffix;
        if (existsSync(file)) unlinkSync(file);
      }
    }
    this.db.prepare("DELETE FROM events WHERE match_id = ?").run(matchId);
    this.db.prepare("DELETE FROM matches WHERE match_id = ?").run(matchId);
    this.keys.destroyMatchKey(matchId);
  }

  refuseMigrateIfMatchesExist(): { ok: true } | { ok: false; reason: string } {
    const files = existsSync(join(this.dataDir, "matches")) ? readdirSync(join(this.dataDir, "matches")) : [];
    if (this.listMatchIds().length > 0 || files.length > 0) {
      return { ok: false, reason: "Migrering vägras så länge någon matchfil finns." };
    }
    return { ok: true };
  }
}
