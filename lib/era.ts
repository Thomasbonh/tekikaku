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

/**
 * Parse the first date found in a block of text.
 * 和暦 is tried first: "2025年" would otherwise swallow an era year.
 */
export function parseJapaneseDate(text: string): JapaneseDate | null {
  const src = toHalfWidthDigits(text);

  const wareki = src.match(
    /(令和|平成|昭和|[RHSＲＨＳ])\s*(元|\d{1,2})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日?/,
  );
  if (wareki) {
    const era = ERA_ALIAS[wareki[1]];
    const eraYear = wareki[2] === "元" ? 1 : Number(wareki[2]);
    const year = ERA_OFFSET[era] + eraYear;
    const month = Number(wareki[3]);
    const day = Number(wareki[4]);
    if (isRealDate(year, month, day)) {
      return {
        iso: `${year}-${pad(month)}-${pad(day)}`,
        year,
        month,
        day,
        source: wareki[0].trim(),
        format: "wareki",
        era,
        eraYear,
      };
    }
  }

  const seireki = src.match(
    /(\d{4})\s*[年/\-.]\s*(\d{1,2})\s*[月/\-.]\s*(\d{1,2})\s*日?/,
  );
  if (seireki) {
    const year = Number(seireki[1]);
    const month = Number(seireki[2]);
    const day = Number(seireki[3]);
    if (isRealDate(year, month, day)) {
      return {
        iso: `${year}-${pad(month)}-${pad(day)}`,
        year,
        month,
        day,
        source: seireki[0].trim(),
        format: "seireki",
      };
    }
  }

  return null;
}

/** 2023-10-01: the day the Invoice System (インボイス制度) came into force. */
export const INVOICE_SYSTEM_START = "2023-10-01";

export function isBeforeInvoiceSystem(iso: string): boolean {
  return iso < INVOICE_SYSTEM_START;
}
