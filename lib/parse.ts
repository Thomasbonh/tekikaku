import { parseJapaneseDate } from "./era";
import { findRegistrationNumbers } from "./number";
import type { ParsedInvoice, RateBlock, TaxRate } from "./types";

/**
 * Heuristic reader for Japanese invoice text.
 *
 * There is no standard layout for a 請求書: every accounting package prints
 * its own. This reads the shapes that actually show up — label/value lines,
 * per-rate blocks, 和暦 and 西暦 dates, full-width digits — and reports what
 * it could not find rather than guessing.
 */

/**
 * Unicode NFKC, which is doing more work here than it looks.
 *
 * Besides the obvious — full-width digits, ％, ：, ，, ideographic and
 * non-breaking spaces, half-width katakana — it repairs a class of damage
 * that real invoice PDFs arrive with: generators that map CJK glyphs to the
 * Kangxi radical block instead of the ideographs. Printing this project's own
 * sample invoice to PDF through Chrome produces 請求⽇ (U+2F47 KANGXI RADICAL
 * SUN), not 請求日, and every label match would miss by one code point.
 * NFKC folds U+2F47 back to 日. CJK compatibility ideographs go the same way.
 */
function normalize(text: string): string {
  return text.normalize("NFKC");
}

/** Every yen amount on a line, in order. */
function amountsOf(line: string): number[] {
  const out: number[] = [];
  const re = /¥?\s*(\d{1,3}(?:,\d{3})+|\d+)\s*円?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    const value = Number(m[1].replace(/,/g, ""));
    // A bare "8" or "10" right before a % sign is a rate, not an amount.
    const after = line.slice(m.index + m[0].length);
    if (/^\s*%/.test(after)) continue;
    out.push(value);
  }
  return out;
}

function rateOf(line: string): TaxRate | null {
  if (/(?:^|[^0-9])10\s*%/.test(line)) return 10;
  if (/(?:^|[^0-9])8\s*%/.test(line)) return 8;
  return null;
}

// ㈱ and ㈲ are everywhere on Japanese invoices; NFKC turns them into (株) and (有).
const ISSUER_HINT = /(株式会社|有限会社|合同会社|合資会社|合名会社|個人事業主|\(株\)|\(有\))/;
const RECIPIENT_HINT = /(御中|様)\s*$/;
const TAX_LABEL = /(消費税|税額)/;
const GROSS_LABEL = /(税込)/;
const TOTAL_LABEL = /(合計|ご請求金額|請求金額|総額|お支払金額)/;
const DATE_LABEL = /(請求日|発行日|取引(年月)?日|日付|年月日)/;
const CONTACT_LINE = /(TEL|FAX|電話|〒|E-?mail|https?:)/i;
const ADDRESS_LINE = /^(住所\s*:?\s*)?(東京都|北海道|京都府|大阪府|.{2,3}県)/;
/** Something written as a price: ¥ / 円, digit grouping, or a trailing number. */
const PRICE = /¥\s*\d|\d\s*円|\d{1,3}(?:,\d{3})+|(?:^|\s)\d{2,}\s*$/;

function upsert(blocks: Map<TaxRate, RateBlock>, rate: TaxRate): RateBlock {
  const found = blocks.get(rate);
  if (found) return found;
  const created: RateBlock = { rate };
  blocks.set(rate, created);
  return created;
}

export function parseInvoice(rawInput: string): ParsedInvoice {
  const raw = rawInput;
  const text = normalize(rawInput);
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // ── 登録番号 ────────────────────────────────────────────────
  const numbers = findRegistrationNumbers(text);
  const registrationNumber = numbers[0] ?? null;

  // ── 交付を受ける事業者 (recipient) ──────────────────────────
  let recipient: string | null = null;
  for (const line of lines) {
    if (RECIPIENT_HINT.test(line)) {
      recipient = line.replace(/\s*(御中|様)\s*$/, "").replace(/^(宛先|請求先)\s*:?\s*/, "").trim();
      if (recipient) break;
    }
  }

  // ── 発行事業者 (issuer) ─────────────────────────────────────
  let issuer: string | null = null;
  const numberLineIndex = lines.findIndex((l) => /[Tt]\s*\d/.test(l) && /登録番号|インボイス|[Tt]\d{13}/.test(l));
  const candidates: string[] = [];
  if (numberLineIndex >= 0) {
    for (let i = Math.max(0, numberLineIndex - 3); i <= Math.min(lines.length - 1, numberLineIndex + 3); i++) {
      candidates.push(lines[i]);
    }
  }
  candidates.push(...lines);
  for (const line of candidates) {
    if (!ISSUER_HINT.test(line)) continue;
    if (RECIPIENT_HINT.test(line)) continue;
    issuer = line
      .replace(/^(発行者|請求元|発行事業者|売手)\s*:?\s*/, "")
      .replace(/登録番号.*$/, "")
      .replace(/[Tt]\s*\d[\d\s-]*$/, "")
      .trim();
    if (issuer) break;
  }
  // Fallback: a sole proprietor or a shop has no 株式会社 in its name. The
  // line sitting just above the registration number is almost always it.
  if (!issuer && numberLineIndex > 0) {
    for (let i = numberLineIndex - 1; i >= Math.max(0, numberLineIndex - 3); i--) {
      const line = lines[i];
      if (RECIPIENT_HINT.test(line)) continue;
      if (DATE_LABEL.test(line) || parseJapaneseDate(line)) continue;
      if (/請求書|領収書|レシート|御請求|明細/.test(line)) continue;
      if (amountsOf(line).length > 0) continue;
      issuer = line.trim();
      break;
    }
  }
  // Or on the same line: "カフェ・シズカ 登録番号 T…"
  if (!issuer && numberLineIndex >= 0) {
    const inline = lines[numberLineIndex].split(/登録番号|インボイス番号/)[0].trim();
    if (inline && !amountsOf(inline).length) issuer = inline;
  }

  // ── 取引年月日 ──────────────────────────────────────────────
  let date = null;
  const labelledDateLine = lines.find((l) => DATE_LABEL.test(l) && parseJapaneseDate(l));
  if (labelledDateLine) date = parseJapaneseDate(labelledDateLine);
  if (!date) date = parseJapaneseDate(text);

  // ── 税率ごとの区分 ──────────────────────────────────────────
  const blocks = new Map<TaxRate, RateBlock>();
  for (const line of lines) {
    const rate = rateOf(line);
    if (rate === null) continue;
    if (TOTAL_LABEL.test(line) && !TAX_LABEL.test(line) && amountsOf(line).length === 1) {
      // "合計 (10%対象) 110,000" — treat as the rate's gross.
      const block = upsert(blocks, rate);
      block.gross ??= amountsOf(line)[0];
      continue;
    }

    const amounts = amountsOf(line);
    if (amounts.length === 0) continue;
    const block = upsert(blocks, rate);

    const isTaxLine = TAX_LABEL.test(line);

    if (amounts.length === 1) {
      if (isTaxLine) block.tax ??= amounts[0];
      else if (GROSS_LABEL.test(line)) block.gross ??= amounts[0];
      else block.net ??= amounts[0];
      continue;
    }

    // Two or more amounts on one line: subtotal first, tax second.
    const [first, second] = amounts;
    if (isTaxLine) {
      if (GROSS_LABEL.test(line)) block.gross ??= first;
      else block.net ??= first;
      block.tax ??= second;
    } else {
      if (GROSS_LABEL.test(line)) block.gross ??= first;
      else block.net ??= first;
    }
  }

  // ── 軽減税率である旨 ────────────────────────────────────────
  const hasMark = /[※*＊]/.test(text);
  const explainsMark = /軽減税率/.test(text);
  const reducedRateMarked = (hasMark && explainsMark) || /軽減税率対象/.test(text);

  // ── 取引内容 ────────────────────────────────────────────────
  // An item line is words plus a price. Addresses (渋谷区神宮前1-2-3), phone
  // numbers and postcodes also mix words and digits, and must not be enough
  // to satisfy ③ on an invoice that lists no item at all.
  const items = lines.filter((line) => {
    if (rateOf(line) !== null) return false;
    if (TOTAL_LABEL.test(line) || TAX_LABEL.test(line)) return false;
    if (DATE_LABEL.test(line) || parseJapaneseDate(line)) return false;
    if (RECIPIENT_HINT.test(line) || ISSUER_HINT.test(line)) return false;
    if (/登録番号|請求書|御請求/.test(line)) return false;
    if (findRegistrationNumbers(line).length > 0) return false;
    if (CONTACT_LINE.test(line) || ADDRESS_LINE.test(line)) return false;
    return PRICE.test(line) && /[ぁ-んァ-ヶ一-龠A-Za-z]/.test(line);
  });

  // ── 合計 ────────────────────────────────────────────────────
  let total: number | null = null;
  for (const line of lines) {
    if (!TOTAL_LABEL.test(line)) continue;
    if (rateOf(line) !== null) continue;
    const amounts = amountsOf(line);
    if (amounts.length > 0) {
      total = amounts[amounts.length - 1];
      break;
    }
  }

  return {
    registrationNumber,
    issuer: issuer || null,
    recipient: recipient || null,
    date,
    items,
    blocks: [...blocks.values()].sort((a, b) => b.rate - a.rate),
    reducedRateMarked,
    total,
    raw,
  };
}
