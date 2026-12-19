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
 * Verified against real numbers — 7000012050002 is the NTA's own 法人番号:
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

/**
 * Find every registration-number-shaped token in a block of text: a "T", then
 * digits, possibly split by dashes or by spaces (PDF extraction sometimes
 * spaces out every character).
 *
 * A token is returned with however many digits it really has. Cutting it to
 * 13 would turn a 14-digit typo into a "valid" number, and requiring exactly
 * 13 would report a 12-digit one as missing; both are wrong-length errors for
 * the validator to name. Space-separated groups are only joined while they
 * fit inside 13 digits, so a date or an amount further along the line is not
 * borrowed to make up the count. Fewer than 10 digits is not a candidate.
 */
export function findRegistrationNumbers(text: string): string[] {
  const re =
    /(?<![A-Za-z])[TtＴｔ][ \t　]*([0-9０-９][0-9０-９‐‑‒–—―ー−-]*(?:[ \t　]+[0-9０-９][0-9０-９‐‑‒–—―ー−-]*)*)/g;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const m of text.matchAll(re)) {
    const chunks = m[1].split(/[ \t　]+/).map((c) => normalizeRegistrationNumber(c));
    let digits = chunks[0];
    for (const chunk of chunks.slice(1)) {
      if (digits.length + chunk.length > 13) break;
      digits += chunk;
    }
    if (digits.length < 10) continue;
    const n = `T${digits}`;
    if (!seen.has(n)) {
      seen.add(n);
      out.push(n);
    }
  }
  return out;
}
