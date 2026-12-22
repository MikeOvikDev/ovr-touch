/** Kanonisk JSON med sorterade nycklar. Hashfält ingår inte. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value && typeof value === "object") {
    const input = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(input).sort()) {
      if (key === "hash" || key === "prev_hash" || key === "prevHash") continue;
      const item = input[key];
      if (item !== undefined) out[key] = sortValue(item);
    }
    return out;
  }
  return value;
}
