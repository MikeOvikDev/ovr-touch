const MATCH_ID_PATTERN = /^[a-zA-Z0-9_-]{1,64}$/;

export function isSafeMatchId(value: unknown): value is string {
  return typeof value === "string" && MATCH_ID_PATTERN.test(value);
}

export function assertSafeMatchId(value: unknown): string {
  if (!isSafeMatchId(value)) {
    throw new Error("INVALID_MATCH_ID");
  }
  return value;
}
