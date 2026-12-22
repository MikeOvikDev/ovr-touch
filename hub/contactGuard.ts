const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /(?:\+|00)\d[\d\s-]{6,}\d|\b0\d(?:[\s-]?\d){7,}\b/;

export function containsContactDetail(value: unknown): boolean {
  if (typeof value === "string") return EMAIL.test(value) || PHONE.test(value);
  if (Array.isArray(value)) return value.some((item) => containsContactDetail(item));
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some((item) => containsContactDetail(item));
  }
  return false;
}
