import type { PilotEvent } from "../domain/events";
import type { PilotRole } from "../domain/roles";
import { enqueueHubEvent, markHubEventRejected, markHubEventSynced, pendingHubEvents } from "./hubOutbox";
import { assertClientDemoMode } from "./liveMode";

export interface HubClockState {
  mode: string;
  period: string;
  remainingSec: number;
  clockRunning: boolean;
  score: { home: number; away: number };
  lastHubSeq: number;
  homeName: string;
  awayName: string;
  clockInput: "simulated" | "manual";
}

export interface HubSnapshot {
  events: PilotEvent[];
  clock: HubClockState;
  clockReceivedAt: number;
  role: PilotRole;
  pseudonym: string;
}

type Listener = (snapshot: HubSnapshot) => void;

export class HubSyncClient {
  private socket: WebSocket | null = null;
  private events: PilotEvent[] = [];
  private clock: HubClockState | null = null;
  private clockReceivedAt = 0;
  private closed = false;
  private rejectListener: ((eventId: string, code: string) => void) | null = null;
  private retryMs = 500;
  readonly role: PilotRole;
  readonly pseudonym: string;
  private readonly matchId: string;
  private readonly token: string;
  private readonly onChange: Listener;

  constructor(input: { matchId: string; token: string; role: PilotRole; pseudonym: string; onChange: Listener }) {
    this.matchId = input.matchId;
    this.token = input.token;
    this.role = input.role;
    this.pseudonym = input.pseudonym;
    this.onChange = input.onChange;
  }

  connect(): void {
    this.closed = false;
    this.open();
  }

  disconnect(): void {
    this.closed = true;
    this.socket?.close();
    this.socket = null;
  }

  async send(event: PilotEvent): Promise<void> {
    await enqueueHubEvent(event);
    this.flush();
  }

  private open(): void {
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    const socket = new WebSocket(protocol + "//" + location.host + "/api/ws");
    this.socket = socket;
    socket.addEventListener("open", () => {
      this.retryMs = 500;
      const afterSeq = this.events.at(-1)?.hubSeq ?? 0;
      socket.send(JSON.stringify({ type: "hello", token: this.token, matchId: this.matchId, afterSeq }));
    });
    socket.addEventListener("message", (message) => {
      const body = JSON.parse(String(message.data)) as {
        type: string;
        events?: PilotEvent[];
        event?: PilotEvent;
        clock?: HubClockState;
        eventId?: string;
        code?: string;
      };
      if (body.type === "nack" && body.eventId) {
        void markHubEventRejected(body.eventId, body.code ?? "ERR_SCHEMA");
        this.rejectListener?.(body.eventId, body.code ?? "ERR_SCHEMA");
        return;
      }
      if (body.type === "snapshot" && body.events && body.clock) {
        this.merge(body.events);
        this.clock = body.clock;
        this.clockReceivedAt = Date.now();
        this.emit();
        void this.resendPending();
        return;
      }
      if (body.type === "event" && body.event && body.clock) {
        this.merge([body.event]);
        this.clock = body.clock;
        this.clockReceivedAt = Date.now();
        this.emit();
        return;
      }
      if (body.type === "clock" && body.clock) {
        this.clock = body.clock;
        this.clockReceivedAt = Date.now();
        this.emit();
        return;
      }
      if (body.type === "ack" && body.eventId) {
        void markHubEventSynced(body.eventId);
        if (body.event) this.merge([body.event]);
        this.emit();
      }
    });
    socket.addEventListener("close", () => {
      if (this.closed) return;
      const wait = this.retryMs;
      this.retryMs = Math.min(this.retryMs * 2, 8000);
      window.setTimeout(() => {
        if (!this.closed) this.open();
      }, wait);
    });
  }

  private async resendPending(): Promise<void> {
    const pending = await pendingHubEvents(this.matchId);
    for (const event of pending) this.flushEvent(event);
  }

  private flush(): void {
    void this.resendPending();
  }

  private flushEvent(event: PilotEvent): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return;
    this.socket.send(JSON.stringify({ type: "append", event }));
  }

  private merge(incoming: PilotEvent[]): void {
    const byId = new Map(this.events.map((event) => [event.id, event]));
    for (const event of incoming) byId.set(event.id, event);
    this.events = [...byId.values()].sort((a, b) => (a.hubSeq ?? 0) - (b.hubSeq ?? 0));
  }

  private emit(): void {
    if (!this.clock) return;
    this.onChange({
      events: this.events,
      clock: this.clock,
      clockReceivedAt: this.clockReceivedAt,
      role: this.role,
      pseudonym: this.pseudonym,
    });
  }
}

/** Räknar ned lokalt mellan hubbens klockmeddelanden. Hubbens tillstånd är ankaret. */
export function interpolateClock(clock: HubClockState, receivedAt: number, nowMs: number): HubClockState {
  if (!clock.clockRunning) return clock;
  const elapsed = Math.max(0, Math.floor((nowMs - receivedAt) / 1000));
  return { ...clock, remainingSec: Math.max(0, clock.remainingSec - elapsed) };
}

export async function hubHealth(): Promise<boolean> {
  try {
    const res = await fetch("/api/health");
    if (!res.ok) return false;
    const body = (await res.json()) as { ok?: boolean; dataMode?: string };
    assertClientDemoMode(body.dataMode ?? "");
    return body.ok === true;
  } catch {
    return false;
  }
}

export async function createDemoMatch(input: {
  matchId: string;
  homeName: string;
  awayName: string;
  clockInput: "simulated" | "manual";
  dataMode?: string;
}): Promise<void> {
  assertClientDemoMode(input.dataMode ?? "demo");
  const res = await fetch("/api/matches", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      matchId: input.matchId,
      dataMode: "demo",
      homeName: input.homeName,
      awayName: input.awayName,
      rulesVersion: "SIF-2025-2026-r1",
      clockInput: input.clockInput,
    }),
  });
  if (!res.ok) {
    const body = (await res.json()) as { code?: string };
    throw new Error(body.code ?? "CREATE_FAILED");
  }
}

export async function openSession(matchId: string, role: PilotRole, deviceId: string): Promise<{ token: string; pseudonym: string }> {
  const res = await fetch("/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ matchId, role, deviceId }),
  });
  if (!res.ok) throw new Error("SESSION_FAILED");
  return (await res.json()) as { token: string; pseudonym: string };
}

export async function listDemoMatches(): Promise<Array<{ matchId: string; homeName: string; awayName: string }>> {
  const res = await fetch("/api/matches");
  if (!res.ok) return [];
  const body = (await res.json()) as { matches: Array<{ matchId: string; homeName: string; awayName: string; dataMode: string }> };
  for (const match of body.matches) assertClientDemoMode(match.dataMode);
  return body.matches;
}
