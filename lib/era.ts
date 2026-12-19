/**
 * Japanese date handling: 和暦 (imperial era) and 西暦 (Gregorian).
 *
 * Invoices in Japan are written either way, and often mix the two inside one
 * document. 元年 ("first year") is year 1 of an era.
 *
 *   令和1年 (令和元年) = 2019    →  西暦 = 2018 + N
 *   平成1年               = 1989    →  西暦 = 1988 + N
 *   昭和1年               = 1926    →  西暦 = 1925 + N
 */

export type Era = "令和" | "平成" | "昭和";

const ERA_OFFSET: Record<Era, number> = {
  令和: 2018,
  平成: 1988,
  昭和: 1925,
};

/**
 * The days each era actually covers. An era changes on a fixed day, not on
 * 1 January: 平成31年4月30日 is followed by 令和元年5月1日, so 令和元年4月1日
 * and 平成31年5月1日 are both dates that never existed — and they do turn up
 * on documents printed by software that was not updated in 2019.
 */
const ERA_RANGE: Record<Era, { from: string; to: string | null }> = {
  令和: { from: "2019-05-01", to: null },
  平成: { from: "1989-01-08", to: "2019-04-30" },
  昭和: { from: "1926-12-25", to: "1989-01-07" },
};

const ERA_ALIAS: Record<string, Era> = {
  令和: "令和",
  R: "令和",
  Ｒ: "令和",
  平成: "平成",
  H: "平成",
  Ｈ: "平成",
  昭和: "昭和",
  S: "昭和",
  Ｓ: "昭和",
};

export interface JapaneseDate {
  /** ISO 8601, e.g. "2025-03-31" */
  iso: string;
  year: number;
  month: number;
  day: number;
  /** How it was written on the document. */
  source: string;
  format: "wareki" | "seireki";
  era?: Era;
  eraYear?: number;
  /** A 和暦 date that falls outside its era (e.g. 令和元年4月1日). */
  eraOutOfRange?: boolean;
}

function toHalfWidthDigits(s: string): string {
  return s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function isRealDate(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** 西暦 years outside this range are a phone number or a code, not a date. */
const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

/**
 * Parse the first real date found in a block of text.
 *
 * 和暦 is tried first: "2025年" would otherwise swallow an era year. Every
 * candidate is tried in order, so a first match that is not a real date
 * (2月30日, or 0120-11-22 from a free-dial number) does not hide a later one.
 *
 * A 和暦 date that is a real calendar day but outside its era is still
 * returned, flagged eraOutOfRange, so the validator can say what is wrong
 * with it instead of reporting the date as missing.
 */
export function parseJapaneseDate(text: string): JapaneseDate | null {
  const src = toHalfWidthDigits(text);

  const wareki = src.matchAll(
    /(令和|平成|昭和|(?<![A-Za-z])[RHSＲＨＳ])\s*(元|\d{1,2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/g,
  );
  for (const m of wareki) {
    const era = ERA_ALIAS[m[1]];
    const eraYear = m[2] === "元" ? 1 : Number(m[2]);
    const year = ERA_OFFSET[era] + eraYear;
    const month = Number(m[3]);
    const day = Number(m[4]);
    if (!isRealDate(year, month, day)) continue;
    const iso = `${year}-${pad(month)}-${pad(day)}`;
    const range = ERA_RANGE[era];
    const outOfRange = eraYear < 1 || iso < range.from || (range.to !== null && iso > range.to);
    return {
      iso,
      year,
      month,
      day,
      source: m[0].trim(),
      format: "wareki",
      era,
      eraYear,
      ...(outOfRange ? { eraOutOfRange: true } : {}),
    };
  }

  const seireki = src.matchAll(
    /(?<!\d)(\d{4})\s*[年/\-.]\s*(\d{1,2})\s*[月/\-.]\s*(\d{1,2})(?!\d)\s*日?/g,
  );
  for (const m of seireki) {
    const year = Number(m[1]);
    const month = Number(m[2]);
    const day = Number(m[3]);
    if (year < MIN_YEAR || year > MAX_YEAR || !isRealDate(year, month, day)) continue;
    return {
      iso: `${year}-${pad(month)}-${pad(day)}`,
      year,
      month,
      day,
      source: m[0].trim(),
      format: "seireki",
    };
  }

  return null;
}

/** 2023-10-01: the day the Invoice System (インボイス制度) came into force. */
export const INVOICE_SYSTEM_START = "2023-10-01";

export function isBeforeInvoiceSystem(iso: string): boolean {
  return iso < INVOICE_SYSTEM_START;
}
