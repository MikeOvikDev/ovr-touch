const EMAIL = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;
const PHONE = /(?:\+|00)\d[\d\s-]{6,}\d|\b0\d(?:[\s-]?\d){7,}\b/;

/** Testläget tar inte emot e-postadresser eller telefonnummer. */
export function containsContactDetail(value: string): boolean {
  return EMAIL.test(value) || PHONE.test(value);
}

export function rejectContactDetail(value: string): string {
  if (containsContactDetail(value)) {
    throw new Error("ERR_CONTACT");
  }
  return value;
}
