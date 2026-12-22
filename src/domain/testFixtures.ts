import type { PilotEvent } from "./events";
import type { PilotRole } from "./roles";

let seq = 0;

export function resetFixtureSeq(): void {
  seq = 0;
}

export function ev(
  partial: Partial<PilotEvent> & Pick<PilotEvent, "id" | "type" | "actorRole">
): PilotEvent {
  seq += 1;
  return {
    matchId: "demo-001",
    schemaversion: 3,
    hubSeq: partial.hubSeq ?? seq,
    deviceId: "dev-1",
    deviceSeq: partial.deviceSeq ?? seq,
    actorPseudonym: partial.actorPseudonym ?? "p-" + partial.actorRole,
    recordedAt: partial.recordedAt ?? "2026-12-22T18:00:00.000Z",
    ...partial,
  };
}

export function readyMeta() {
  return {
    matchId: "demo-001",
    rulesVersion: "SIF-2025-2026-r1",
    dataMode: "demo" as const,
    createdAt: "2026-12-22T10:00:00.000Z",
    homeName: "Hemmalaget",
    awayName: "Bortalaget",
    clockInput: "simulated" as const,
    settingsOk: true,
    officialsOk: true,
    sidesOk: true,
  };
}

export function session(role: PilotRole) {
  return { sessionRole: role, sessionPseudonym: "p-" + role };
}
