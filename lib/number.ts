/**
 * 登録番号 (qualified-invoice registration number) handling.
 *
 * A registration number is the letter "T" followed by a 13-digit number.
 * For a company, those 13 digits are its 法人番号 (corporate number); for a
 * sole proprietor, a number assigned by the NTA. In both cases the first of
 * the 13 digits is a check digit computed from the remaining 12.
 *
 * Check digit, as defined by the 国税庁 (National Tax Agency):
 *
 *     check = 9 - ( Σ(n=1..12) Pn × Qn ) mod 9
 *
 *     Pn = the n-th digit from the RIGHT of the 12-digit base number
 *     Qn = 1 when n is odd, 2 when n is even
 *
 * Verified against the NTA's own published examples:
 *   7000012050002 → base 000012050002, odd sum 9, even sum 1
 *                   9 + 1×2 = 11, 11 mod 9 = 2, 9 − 2 = 7 ✓
 *   base 012401043351 → Σ = 34, 34 mod 9 = 7, 9 − 7 = 2 ✓
 */

export type NumberVerdict =
  | { ok: true; normalized: string; digits: string; checkDigit: number }
  | { ok: false; reason: NumberProblem; normalized: string | null; expected?: number };

export type NumberProblem =
  | "missing"
  | "no-t-prefix"
  | "wrong-length"
  | "non-numeric"
  | "bad-check-digit";

/** Full-width → half-width, and strip the separators people actually type. */
export function normalizeRegistrationNumber(raw: string): string {
  return raw
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/[Ｔｔ]/g, "T")
    .replace(/[‐‑‒–—―ー−\-]/g, "")
    .replace(/[\s　]/g, "")
    .toUpperCase();
}

/** The check digit the NTA formula produces for a 12-digit base number. */
export function computeCheckDigit(base12: string): number {
  if (!/^\d{12}$/.test(base12)) {
    throw new Error(`base must be 12 digits, received "${base12}"`);
  }
  let sum = 0;
  // n counts from the right, starting at 1.
  for (let n = 1; n <= 12; n++) {
    const digit = Number(base12[12 - n]);
    sum += digit * (n % 2 === 1 ? 1 : 2);
  }
  return 9 - (sum % 9);
}

/** Full verification of a registration number as written on an invoice. */
export function verifyRegistrationNumber(raw: string | null | undefined): NumberVerdict {
  if (!raw || !raw.trim()) {
    return { ok: false, reason: "missing", normalized: null };
  }

  const normalized = normalizeRegistrationNumber(raw);

  if (!normalized.startsWith("T")) {
    return { ok: false, reason: "no-t-prefix", normalized };
  }

  const digits = normalized.slice(1);

  if (!/^\d*$/.test(digits)) {
    return { ok: false, reason: "non-numeric", normalized };
  }
  if (digits.length !== 13) {
    return { ok: false, reason: "wrong-length", normalized };
  }

  const checkDigit = Number(digits[0]);
  const expected = computeCheckDigit(digits.slice(1));

  if (checkDigit !== expected) {
    return { ok: false, reason: "bad-check-digit", normalized, expected };
  }

  return { ok: true, normalized, digits, checkDigit };
}

/** Find every registration-number-shaped token in a block of text. */
export function findRegistrationNumbers(text: string): string[] {
  const matches = text.match(/[TＴｔ][\s　]*[0-9０-９][0-9０-９\s　‐‑–—ー−-]{11,20}/g) ?? [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of matches) {
    const n = normalizeRegistrationNumber(m).slice(0, 14);
    if (n.length === 14 && !seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  }
  return out;
}
