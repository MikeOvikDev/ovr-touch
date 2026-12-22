import type { MatchEvent } from "./matchLogic";

/** Kvittens från hubben eller en mock. ACK betyder mottaget, inte att kön får tömmas. */
export interface SyncAck {
  eventId: string;
  accepted: boolean;
}

export interface ProtocolConfirmResult {
  confirmed: boolean;
}

/**
 * Transport mot hubben. Det finns ännu ingen hubb, så klienten pratar bara
 * med det här gränssnittet. Implementationer får inte kräva externa tjänster.
 */
export interface SyncTransport {
  send(events: MatchEvent[]): Promise<SyncAck[]>;
  confirmProtocol(input: { signedAt: string }): Promise<ProtocolConfirmResult>;
}

/**
 * Lokal mock för tester och demo. Gör inga nätverksanrop.
 * `offline` simulerar saknad hubb. `rejectIds` låter tester neka enskilda händelser.
 */
export class MockSyncTransport implements SyncTransport {
  readonly sent: MatchEvent[][] = [];
  readonly confirmCalls: { signedAt: string }[] = [];
  offline = false;
  confirmOk = true;
  delayMs = 0;
  rejectIds: Set<string> = new Set();

  async send(events: MatchEvent[]): Promise<SyncAck[]> {
    if (this.offline) {
      throw new Error("MockSyncTransport: offline");
    }
    if (this.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    }
    this.sent.push(events.map((event) => ({ ...event })));
    return events.map((event) => ({
      eventId: event.id,
      accepted: !this.rejectIds.has(event.id),
    }));
  }

  async confirmProtocol(input: { signedAt: string }): Promise<ProtocolConfirmResult> {
    if (this.offline) {
      throw new Error("MockSyncTransport: offline");
    }
    this.confirmCalls.push({ signedAt: input.signedAt });
    return { confirmed: this.confirmOk };
  }
}
