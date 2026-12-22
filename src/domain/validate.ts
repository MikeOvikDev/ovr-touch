import { AMEND_PATCH_FIELDS, isCorrectionReason, isOffenceCode, isUnreadyReason } from "./codes";
import type { MatchMeta, PilotEvent } from "./events";
import { isBoxRole, isReadOnlyRole, type PilotRole } from "./roles";
import type { ProjectedMatch } from "./projection";
import { shootoutWinner } from "./projection";
import { lastRegulationPeriod } from "./seriesRules";

export type HubErrorCode =
  | "ERR_ROLE"
  | "ERR_INVALID_STATE"
  | "ERR_CLOCK_RUNNING_INPUT_LOCKED"
  | "INPUT_WINDOW_CLOSED"
  | "ERR_NO_WINNER"
  | "SPEAKER_ACTIVE"
  | "ERR_FREETEXT"
  | "ERR_SCHEMA"
  | "HW_KEY_REQUIRED";

export interface ValidationContext {
  projection: ProjectedMatch;
  sessionRole: PilotRole;
  sessionPseudonym: string;
  nowMonotonicMs: number;
  speakerSessionActive: boolean;
  recoveryPending: boolean;
  meta: MatchMeta;
}

export type ValidationResult = { ok: true } | { ok: false; code: HubErrorCode; message: string };

function deny(code: HubErrorCode, message: string): ValidationResult {
  return { ok: false, code, message };
}

const ALLOWED_EVENT_KEYS = new Set([
  "id",
  "matchId",
  "schemaversion",
  "hubSeq",
  "deviceId",
  "deviceSeq",
  "actorRole",
  "actorPseudonym",
  "unverifiedRole",
  "recordedAt",
  "type",
  "team",
  "period",
  "timeStr",
  "playerNo",
  "assist1",
  "assist2",
  "gs",
  "eng",
  "minutes",
  "offenceCode",
  "offsetting",
  "part",
  "linkedPenaltyId",
  "side",
  "clockKind",
  "clockSource",
  "fromSec",
  "toSec",
  "remainingSec",
  "correctsEventId",
  "reason",
  "reserve",
  "hallInfoVersion",
  "reasonCode",
  "finalScore",
  "decidedBy",
  "kind",
  "scope",
  "announcementKey",
  "onBehalfOf",
  "patch",
  "duringRunningClock",
  "clockStopEventId",
  "inputOpenedAfterHubSeq",
  "rounds",
  "round",
  "goalieNo",
  "result",
  "nextPeriod",
  "prev_hash",
  "hash",
]);

const ANNOUNCEMENT_KINDS = new Set(["full_strength", "one_minute_left", "pp_goal"]);

function hasFreeText(event: PilotEvent): boolean {
  const raw = event as unknown as Record<string, unknown>;
  if (typeof raw.note === "string" && raw.note.length > 0) return true;
  if (typeof raw.offence === "string" && raw.offence.length > 0) return true;
  if (event.patch) {
    const patch = event.patch as unknown as Record<string, unknown>;
    if (typeof patch.note === "string" || typeof patch.offence === "string" || typeof patch.name === "string") {
      return true;
    }
  }
  return false;
}

function unknownTopLevelField(event: PilotEvent): string | null {
  for (const key of Object.keys(event)) {
    if (!ALLOWED_EVENT_KEYS.has(key)) return key;
  }
  return null;
}

function clockRoleOk(event: PilotEvent, sessionRole: PilotRole): boolean {
  if (sessionRole === "tidtagare") return event.actorRole === "tidtagare";
  if (sessionRole === "ovr") return event.actorRole === "ovr" && event.reserve === true;
  return false;
}

function inputEvent(type: PilotEvent["type"]): boolean {
  return type === "goal" || type === "penalty" || type === "goalie" || type === "timeout";
}

function completedInputAllowed(event: PilotEvent, ctx: ValidationContext): ValidationResult | null {
  if (!inputEvent(event.type)) return null;
  if (ctx.projection.mode !== "KLOCKAN_GAR") return null;
  if (ctx.sessionRole !== "ovr") return deny("ERR_ROLE", "Bara sekreteraren får slutföra inmatning.");
  if (!event.clockStopEventId || event.clockStopEventId !== ctx.projection.lastStopEventId) {
    return deny("INPUT_WINDOW_CLOSED", "clockStopEventId är inte senaste stopp.");
  }
  if (
    event.inputOpenedAfterHubSeq === undefined ||
    ctx.projection.lastStartHubSeq === null ||
    event.inputOpenedAfterHubSeq >= ctx.projection.lastStartHubSeq
  ) {
    return deny("INPUT_WINDOW_CLOSED", "Guiden öppnades inte före klockstarten.");
  }
  const started = ctx.projection.lastStartMonotonicMs;
  if (started === null || ctx.nowMonotonicMs - started > ctx.projection.rules.inputWindowSec * 1000) {
    return deny("INPUT_WINDOW_CLOSED", "Inmatningsfönstret är stängt.");
  }
  return { ok: true };
}

export function validateEvent(event: PilotEvent, ctx: ValidationContext): ValidationResult {
  if (event.schemaversion !== 3) return deny("ERR_SCHEMA", "schemaversion måste vara 3.");
  if (event.actorRole !== ctx.sessionRole) return deny("ERR_ROLE", "actorRole matchar inte sessionen.");
  if (event.actorPseudonym !== ctx.sessionPseudonym) return deny("ERR_ROLE", "pseudonym matchar inte sessionen.");
  if (hasFreeText(event)) return deny("ERR_FREETEXT", "Fritext är inte tillåten i loggen.");
  const unknown = unknownTopLevelField(event);
  if (unknown) return deny("ERR_SCHEMA", "Okänt fält: " + unknown);
  if (isReadOnlyRole(ctx.sessionRole)) return deny("ERR_ROLE", "Rollen får bara läsa.");

  if (ctx.recoveryPending) {
    const recoveryStop =
      event.type === "clock" && event.clockKind === "stop" && event.reason === "recovery" && clockRoleOk(event, ctx.sessionRole);
    if (!recoveryStop) return deny("ERR_INVALID_STATE", "Skrivningar är spärrade under recoveryPending.");
  }

  const mode = ctx.projection.mode;

  if (event.type === "clock") {
    if (!clockRoleOk(event, ctx.sessionRole)) return deny("ERR_ROLE", "Klockhändelse kräver tidtagare eller reserv.");
    if (mode === "FORBEREDELSE" || mode === "AVSLUTAD") {
      return deny("ERR_INVALID_STATE", "Klockhändelser är spärrade i detta läge.");
    }
    if (mode === "SHOOTOUT" && event.clockKind !== "correct") {
      return deny("ERR_INVALID_STATE", "Klockan är låst i straffläggning.");
    }
    if (event.clockKind === "start") {
      if (ctx.projection.clockRunning) return deny("ERR_INVALID_STATE", "Klockan går redan.");
      if (mode !== "KLAR_FOR_START" && mode !== "KLOCKAN_STOPPAD") {
        return deny("ERR_INVALID_STATE", "Klockan kan inte startas i detta läge.");
      }
      if ((event.remainingSec ?? event.toSec ?? ctx.projection.remainingSec) <= 0 && mode !== "KLAR_FOR_START") {
        return deny("ERR_INVALID_STATE", "Klockan kan inte startas på 00:00.");
      }
    }
    if (event.clockKind === "stop" && !ctx.projection.clockRunning && event.reason !== "recovery") {
      return deny("ERR_INVALID_STATE", "Klockan står redan.");
    }
    if (event.clockKind === "correct") {
      if (ctx.sessionRole !== "tidtagare" && !(ctx.sessionRole === "ovr" && event.reserve === true)) {
        return deny("ERR_ROLE", "Klockrättelse kräver tidtagare eller reserv.");
      }
    }
    return { ok: true };
  }

  if (event.type === "match_ready") {
    if (ctx.sessionRole !== "ovr") return deny("ERR_ROLE", "Bara sekreteraren sätter klar för start.");
    if (mode !== "FORBEREDELSE") return deny("ERR_INVALID_STATE", "Matchen är inte i förberedelse.");
    if (!ctx.meta.settingsOk || !ctx.meta.officialsOk || !ctx.meta.sidesOk) {
      return deny("ERR_INVALID_STATE", "Inställningar, funktionärer och sidor måste vara OK.");
    }
    return { ok: true };
  }

  if (event.type === "match_unready") {
    if (ctx.sessionRole !== "ovr") return deny("ERR_ROLE", "Bara sekreteraren kan ångra klar för start.");
    if (mode !== "KLAR_FOR_START" || ctx.projection.firstClockStart) {
      return deny("ERR_INVALID_STATE", "match_unready bara före första klockstart.");
    }
    if (!isUnreadyReason(event.reasonCode)) return deny("ERR_SCHEMA", "reasonCode krävs.");
    return { ok: true };
  }

  if (event.type === "shot") {
    if (mode === "SHOOTOUT") return deny("ERR_INVALID_STATE", "Skott är stängt i straffläggning.");
    if (mode !== "KLOCKAN_GAR" && mode !== "KLOCKAN_STOPPAD") {
      return deny("ERR_INVALID_STATE", "Skott bara under match.");
    }
    if (ctx.sessionRole === "ovr") return { ok: true };
    if (!isBoxRole(ctx.sessionRole)) return deny("ERR_ROLE", "Skott registreras av bås eller sekreterare.");
    return { ok: true };
  }

  if (event.type === "announcement_trigger") {
    if (ctx.sessionRole !== "tidtagare") return deny("ERR_ROLE", "Bara tidtagaren trycker fram utrop.");
    if (ctx.meta.clockInput !== "manual") return deny("ERR_INVALID_STATE", "Manuellt utrop bara i manuellt klockläge.");
    if (mode !== "KLOCKAN_GAR" && mode !== "KLOCKAN_STOPPAD") {
      return deny("ERR_INVALID_STATE", "Utrop bara under match.");
    }
    if (!event.kind || !ANNOUNCEMENT_KINDS.has(event.kind)) {
      return deny("ERR_SCHEMA", "Ogiltig announcement kind.");
    }
    return { ok: true };
  }

  if (event.type === "speaker_ack" || event.type === "speaker_skip") {
    if (!event.announcementKey) return deny("ERR_SCHEMA", "announcementKey krävs.");
    if (ctx.sessionRole === "speaker") return { ok: true };
    if (event.type === "speaker_ack" && ctx.sessionRole === "ovr" && event.onBehalfOf === "speaker") {
      if (ctx.speakerSessionActive) return deny("SPEAKER_ACTIVE", "Speakern är aktiv.");
      return { ok: true };
    }
    return deny("ERR_ROLE", "Bara speakern kvitterar.");
  }

  if (event.type === "amend" || event.type === "void") {
    if (ctx.sessionRole !== "ovr") return deny("ERR_ROLE", "Bara sekreteraren rättar matchhändelser.");
    if (mode === "FORBEREDELSE") return deny("ERR_INVALID_STATE", "Rättelse tillåts inte i förberedelse.");
    if (!event.correctsEventId || !isCorrectionReason(event.reasonCode)) {
      return deny("ERR_SCHEMA", "correctsEventId och reasonCode krävs.");
    }
    const target = ctx.projection.events.find((item) => item.id === event.correctsEventId);
    if (!target) return deny("ERR_INVALID_STATE", "Rättelsen pekar inte på en känd händelse.");
    if (target.type === "amend" || target.type === "void") {
      return deny("ERR_INVALID_STATE", "Rättelse av en rättelse avvisas.");
    }
    if (event.type === "amend" && event.patch) {
      for (const key of Object.keys(event.patch)) {
        if (!(AMEND_PATCH_FIELDS as readonly string[]).includes(key) && key !== "offsetting" && key !== "result" && key !== "round" && key !== "goalieNo") {
          return deny("ERR_SCHEMA", "patch innehåller otillåtet fält.");
        }
      }
      if (event.patch.offenceCode !== undefined && !isOffenceCode(event.patch.offenceCode)) {
        return deny("ERR_SCHEMA", "Ogiltig offenceCode i patch.");
      }
    }
    if (mode === "KLOCKAN_GAR" && event.duringRunningClock !== true) {
      return deny("ERR_CLOCK_RUNNING_INPUT_LOCKED", "Rättelse under gående klocka måste märkas.");
    }
    return { ok: true };
  }

  if (event.type === "pause") {
    if (ctx.sessionRole !== "tidtagare") return deny("ERR_ROLE", "Bara tidtagaren startar periodpaus.");
    if (mode !== "KLOCKAN_STOPPAD" || ctx.projection.remainingSec !== 0) {
      return deny("ERR_INVALID_STATE", "Paus kräver stoppad klocka på 00:00.");
    }
    return { ok: true };
  }

  if (event.type === "period_advance") {
    if (ctx.sessionRole !== "tidtagare" && ctx.sessionRole !== "ovr") {
      return deny("ERR_ROLE", "Periodbyte kräver tidtagare eller sekreterare.");
    }
    if (mode !== "PERIODPAUS") return deny("ERR_INVALID_STATE", "period_advance bara i periodpaus.");
    return { ok: true };
  }

  if (event.type === "shootout_start") {
    if (!clockRoleOk(event, ctx.sessionRole) && ctx.sessionRole !== "tidtagare") {
      if (!(ctx.sessionRole === "ovr" && event.reserve === true)) {
        return deny("ERR_ROLE", "shootout_start kräver tidtagare eller reserv.");
      }
    }
    if (ctx.sessionRole === "ovr" && event.reserve !== true) return deny("ERR_ROLE", "Reserv kräver reserve: true.");
    if (mode !== "KLOCKAN_STOPPAD") return deny("ERR_INVALID_STATE", "Straffläggning startar från stoppad klocka.");
    if (ctx.projection.period !== "OT" || ctx.projection.remainingSec !== 0) {
      return deny("ERR_INVALID_STATE", "Straffläggning kräver avslutad förlängning.");
    }
    if (ctx.projection.score.home !== ctx.projection.score.away) {
      return deny("ERR_INVALID_STATE", "Straffläggning kräver oavgjort.");
    }
    if (!ctx.projection.rules.shootoutEnabled) return deny("ERR_INVALID_STATE", "Serien saknar straffläggning.");
    return { ok: true };
  }

  if (event.type === "shootout_attempt") {
    if (ctx.sessionRole !== "ovr") return deny("ERR_ROLE", "Bara sekreteraren registrerar strafförsök.");
    if (mode !== "SHOOTOUT") return deny("ERR_INVALID_STATE", "Försök bara i straffläggning.");
    if (!event.team || !event.result || event.playerNo === undefined || event.goalieNo === undefined) {
      return deny("ERR_SCHEMA", "Strafförsök kräver kodfält.");
    }
    return { ok: true };
  }

  if (event.type === "match_end") {
    if (ctx.sessionRole !== "ovr") return deny("ERR_ROLE", "Bara sekreteraren avslutar matchen.");
    if (mode === "SHOOTOUT") {
      const winner = shootoutWinner(
        ctx.projection.shootoutAttempts,
        ctx.projection.shootoutRounds,
        ctx.projection.rules.shootoutSuddenDeath
      );
      if (!winner) return deny("ERR_NO_WINNER", "Straffläggningen saknar vinnare.");
      if (event.decidedBy !== "shootout") return deny("ERR_SCHEMA", "decidedBy ska vara shootout.");
      return { ok: true };
    }
    if (mode !== "KLOCKAN_STOPPAD") return deny("ERR_INVALID_STATE", "match_end från stoppad klocka.");
    if (ctx.projection.remainingSec !== 0) return deny("ERR_INVALID_STATE", "Perioden är inte slut.");
    const last = lastRegulationPeriod(ctx.projection.rules);
    const tied = ctx.projection.score.home === ctx.projection.score.away;
    if (ctx.projection.period !== last && ctx.projection.period !== "OT") {
      return deny("ERR_INVALID_STATE", "Matchen kan inte avslutas efter en tidigare period.");
    }
    if (ctx.projection.period === last && tied && ctx.projection.rules.overtimeEnabled) {
      return deny("ERR_INVALID_STATE", "Oavgjort kräver förlängning.");
    }
    if (ctx.projection.period === "OT" && tied && ctx.projection.rules.shootoutEnabled) {
      return deny("ERR_NO_WINNER", "Oavgjord förlängning kräver straffläggning.");
    }
    return { ok: true };
  }

  if (inputEvent(event.type)) {
    if (mode === "SHOOTOUT") return deny("ERR_INVALID_STATE", "Händelsen är stängd i straffläggning.");
    if (ctx.sessionRole !== "ovr") return deny("ERR_ROLE", "Bara sekreteraren registrerar matchhändelser.");
    if (event.type === "penalty" && event.offenceCode && !isOffenceCode(event.offenceCode)) {
      return deny("ERR_SCHEMA", "Ogiltig offenceCode.");
    }
    if (mode === "KLOCKAN_GAR") {
      const completed = completedInputAllowed(event, ctx);
      if (completed) return completed;
      return deny("ERR_CLOCK_RUNNING_INPUT_LOCKED", "Inmatning kräver stoppad klocka.");
    }
    if (mode !== "KLOCKAN_STOPPAD" && mode !== "PERIODPAUS") {
      return deny("ERR_INVALID_STATE", "Inmatning bara vid stoppad klocka eller paus.");
    }
    return { ok: true };
  }

  return deny("ERR_INVALID_STATE", "Okänd eller otillåten händelse.");
}
