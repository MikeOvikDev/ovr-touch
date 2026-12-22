import type { IncomingMessage } from "node:http";
import type { HubSession } from "./store.ts";

export function isLoopbackAddress(address: string | undefined): boolean {
  if (!address) return false;
  const normalized = address.startsWith("::ffff:") ? address.slice("::ffff:".length) : address;
  return normalized === "127.0.0.1" || normalized === "::1" || normalized === "localhost";
}

function forwardedClient(req: IncomingMessage): string | null {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded !== "string" || forwarded.trim() === "") return null;
  const first = forwarded.split(",")[0]?.trim() ?? "";
  return first.length > 0 ? first : null;
}

/**
 * Retention får köras från localhost, eller med en giltig sekreterarsession.
 * En begäran som Caddy har vidarebefordrat räknas inte som localhost bara för
 * att hubben ser proxyns adress. Då gäller den ursprungliga klientadressen.
 */
export function retentionRequestAllowed(req: IncomingMessage, session: HubSession | null): boolean {
  if (session?.role === "ovr") return true;
  const forwarded = forwardedClient(req);
  if (forwarded) return isLoopbackAddress(forwarded);
  return isLoopbackAddress(req.socket.remoteAddress);
}
