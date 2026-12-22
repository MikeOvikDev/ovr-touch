import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export function normalizeName(value: string): string {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();
}

export function loadForbiddenTeamNames(listPath = resolve("test/forbidden-team-names.txt")): string[] {
  const raw = readFileSync(listPath, "utf8");
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("#"));
}

export function findForbiddenHits(haystack: string, names: readonly string[]): string[] {
  const normalizedHay = normalizeName(haystack);
  const hits: string[] = [];
  for (const name of names) {
    const needle = normalizeName(name);
    if (needle.length < 3) continue;
    const pattern = new RegExp("(^|[^a-z0-9])" + needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z0-9]|$)", "i");
    if (pattern.test(normalizedHay)) hits.push(name);
  }
  return hits;
}
