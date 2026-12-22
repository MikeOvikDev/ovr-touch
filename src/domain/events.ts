import type { PeriodKey, SideKey, TeamKey } from "../matchLogic";
import type { CorrectionReason, OffenceCode, UnreadyReason } from "./codes";
import type { PilotRole } from "./roles";

export const PILOT_SCHEMA_VERSION = 3;

export const PILOT_EVENT_TYPES = [
  "goal",
  "penalty",
  "shot",
  "timeout",
  "goalie",
  "clock",
  "pause",
  "match_ready",
  "match_unready",
  "match_end",
  "period_advance",
  "announcement_trigger",
  "speaker_ack",
  "speaker_skip",
  "amend",
  "void",
  "shootout_start",
  "shootout_attempt",
] as const;

export type PilotEventType = (typeof PILOT_EVENT_TYPES)[number];

export type ClockKind = "start" | "stop" | "tick" | "adjust" | "signal_lost" | "signal_restored" | "correct";

export type AnnouncementKind = "full_strength" | "one_minute_left" | "pp_goal";

export type ShootoutResult = "goal" | "miss" | "saved";

export type DecidedBy = "regulation" | "overtime" | "shootout";

/** Gemensamma fält enligt spec 6.1. actorRole är aldrig "system". */
export interface PilotEvent {
  id: string;
  matchId: string;
  schemaversion: number;
  hubSeq?: number;
  deviceId: string;
  deviceSeq: number;
  actorRole: PilotRole;
  actorPseudonym: string;
  unverifiedRole?: boolean;
  recordedAt: string;
  type: PilotEventType;
  team?: TeamKey;
  period?: PeriodKey;
  timeStr?: string;
  playerNo?: number;
  assist1?: number | null;
  assist2?: number | null;
  gs?: string;
  eng?: boolean;
  minutes?: number;
  offenceCode?: OffenceCode;
  offence?: never;
  note?: never;
  offsetting?: boolean;
  part?: 1 | 2;
  linkedPenaltyId?: string;
  side?: SideKey;
  clockKind?: ClockKind;
  clockSource?: "manuell" | "simulerad";
  fromSec?: number;
  toSec?: number;
  remainingSec?: number;
  correctsEventId?: string;
  reason?: "recovery";
  reserve?: boolean;
  hallInfoVersion?: string;
  reasonCode?: CorrectionReason | UnreadyReason;
  finalScore?: { home: number; away: number };
  decidedBy?: DecidedBy;
  kind?: AnnouncementKind;
  scope?: "period" | "match" | "overtime";
  announcementKey?: string;
  onBehalfOf?: "speaker";
  patch?: AmendPatch;
  duringRunningClock?: boolean;
  clockStopEventId?: string;
  inputOpenedAfterHubSeq?: number;
  rounds?: number;
  round?: number;
  goalieNo?: number;
  result?: ShootoutResult;
  nextPeriod?: PeriodKey;
}

export interface AmendPatch {
  team?: TeamKey;
  playerNo?: number;
  assist1?: number | null;
  assist2?: number | null;
  timeStr?: string;
  period?: PeriodKey;
  minutes?: number;
  offenceCode?: OffenceCode;
  gs?: string;
  eng?: boolean;
  offsetting?: boolean;
  result?: ShootoutResult;
  round?: number;
  goalieNo?: number;
}

export interface MatchMeta {
  matchId: string;
  rulesVersion: string;
  dataMode: "demo" | "live";
  createdAt: string;
  homeName: string;
  awayName: string;
  clockInput: "simulated" | "manual";
  settingsOk: boolean;
  officialsOk: boolean;
  sidesOk: boolean;
}

export function isPilotEventType(value: unknown): value is PilotEventType {
  return typeof value === "string" && (PILOT_EVENT_TYPES as readonly string[]).includes(value);
}
