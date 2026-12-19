import { isBeforeInvoiceSystem } from "./era";
import { verifyRegistrationNumber } from "./number";
import { checkBlock, sumBlocks } from "./tax";
import type { Finding, InvoiceKind, ParsedInvoice, Status, ValidationResult } from "./types";

/** 10002 → "10,002" — readable inside a sentence, in either language. */
const n = (v: number) => v.toLocaleString("ja-JP");

/**
 * 適格請求書の記載事項 — the six particulars an invoice must carry to let the
 * buyer claim input tax credit (仕入税額控除) under the Invoice System:
 *
 *   ① 適格請求書発行事業者の氏名又は名称 及び 登録番号
 *   ② 取引年月日
 *   ③ 取引内容（軽減税率の対象品目である旨）
 *   ④ 税率ごとに区分して合計した対価の額 及び 適用税率
 *   ⑤ 税率ごとに区分した消費税額等
 *   ⑥ 書類の交付を受ける事業者の氏名又は名称
 *
 * 適格簡易請求書 (retail, restaurants, taxis, parking, …) drops ⑥ and needs
 * only ONE of 適用税率 / 消費税額等.
 */

function finding(
  id: string,
  label: string,
  status: Status,
  message: string,
  extra: Partial<Finding> = {},
): Finding {
  return { id, label, status, message, ...extra };
}

export function validateInvoice(parsed: ParsedInvoice, kind: InvoiceKind = "standard"): ValidationResult {
  const findings: Finding[] = [];
  const simplified = kind === "simplified";

  // ── ① 発行事業者の氏名又は名称 ─────────────────────────────
  findings.push(
    parsed.issuer
      ? finding("issuer", "①", "ok", "issuer.found", { evidence: parsed.issuer })
      : finding("issuer", "①", "error", "issuer.missing"),
  );

  // ── ① 登録番号 ──────────────────────────────────────────────
  const number = verifyRegistrationNumber(parsed.registrationNumber);
  if (number.ok) {
    findings.push(
      finding("registration", "①", "ok", "registration.valid", {
        evidence: number.normalized,
        data: { checkDigit: number.checkDigit },
      }),
    );
  } else if (number.reason === "missing") {
    findings.push(finding("registration", "①", "error", "registration.missing"));
  } else if (number.reason === "bad-check-digit") {
    findings.push(
      finding("registration", "①", "error", "registration.checkDigit", {
        evidence: number.normalized ?? undefined,
        data: { expected: number.expected ?? "" },
      }),
    );
  } else {
    findings.push(
      finding("registration", "①", "error", `registration.${number.reason}`, {
        evidence: number.normalized ?? undefined,
      }),
    );
  }

  // ── ② 取引年月日 ────────────────────────────────────────────
  if (!parsed.date) {
    findings.push(finding("date", "②", "error", "date.missing"));
  } else if (parsed.date.eraOutOfRange) {
    findings.push(
      finding("date", "②", "warning", "date.eraOutOfRange", {
        evidence: parsed.date.source,
        data: { source: parsed.date.source, era: parsed.date.era ?? "", iso: parsed.date.iso },
      }),
    );
  } else if (isBeforeInvoiceSystem(parsed.date.iso)) {
    findings.push(
      finding("date", "②", "warning", "date.beforeSystem", {
        evidence: parsed.date.source,
        data: { iso: parsed.date.iso },
      }),
    );
  } else {
    findings.push(
      finding("date", "②", "ok", "date.found", {
        evidence: parsed.date.source,
        data: { iso: parsed.date.iso, format: parsed.date.format },
      }),
    );
  }

  // ── ③ 取引内容 ──────────────────────────────────────────────
  if (parsed.items.length === 0) {
    findings.push(finding("items", "③", "error", "items.missing"));
  } else {
    findings.push(
      finding("items", "③", "ok", "items.found", {
        evidence: parsed.items.slice(0, 3).join(" / "),
        data: { count: parsed.items.length },
      }),
    );
  }

  // 軽減税率の対象品目である旨 — only required when the invoice has 8% lines.
  const hasReduced = parsed.blocks.some((b) => b.rate === 8);
  if (hasReduced) {
    findings.push(
      parsed.reducedRateMarked
        ? finding("reduced-mark", "③", "ok", "reduced.marked")
        : finding("reduced-mark", "③", "error", "reduced.unmarked"),
    );
  }

  // ── ④ 税率ごとの対価の額 及び 適用税率 ─────────────────────
  if (parsed.blocks.length === 0) {
    findings.push(finding("rate-blocks", "④", "error", "blocks.missing"));
  } else {
    const missingBase = parsed.blocks.filter(
      (b) => typeof b.net !== "number" && typeof b.gross !== "number",
    );
    findings.push(
      missingBase.length === 0
        ? finding("rate-blocks", "④", "ok", "blocks.found", {
            data: { rates: parsed.blocks.map((b) => `${b.rate}%`).join(" / ") },
          })
        : finding("rate-blocks", "④", "error", "blocks.incomplete", {
            data: { rates: missingBase.map((b) => `${b.rate}%`).join(" / ") },
          }),
    );
  }

  // ── ⑤ 税率ごとの消費税額等 ──────────────────────────────────
  const missingTax = parsed.blocks.filter((b) => typeof b.tax !== "number");
  if (parsed.blocks.length === 0) {
    findings.push(finding("tax-amount", "⑤", "error", "tax.missing"));
  } else if (missingTax.length === 0) {
    findings.push(finding("tax-amount", "⑤", "ok", "tax.found"));
  } else if (simplified) {
    findings.push(
      finding("tax-amount", "⑤", "ok", "tax.simplifiedOk", {
        data: { rates: missingTax.map((b) => `${b.rate}%`).join(" / ") },
      }),
    );
  } else {
    findings.push(
      finding("tax-amount", "⑤", "error", "tax.missingForRate", {
        data: { rates: missingTax.map((b) => `${b.rate}%`).join(" / ") },
      }),
    );
  }

  // ── ⑥ 交付を受ける事業者 ────────────────────────────────────
  if (simplified) {
    findings.push(finding("recipient", "⑥", "ok", "recipient.notRequired"));
  } else {
    findings.push(
      parsed.recipient
        ? finding("recipient", "⑥", "ok", "recipient.found", { evidence: parsed.recipient })
        : finding("recipient", "⑥", "error", "recipient.missing"),
    );
  }

  // ── 計算チェック: 税率ごとの端数処理 ────────────────────────
  for (const block of parsed.blocks) {
    const check = checkBlock(block);
    if (check.status === "ok") {
      findings.push(
        finding(`calc-${block.rate}`, "計算", "ok", "calc.consistent", {
          data: {
            rate: `${block.rate}%`,
            declared: check.declared === null ? "" : n(check.declared),
            method: check.method ?? "",
          },
        }),
      );
    } else if (check.status === "mismatch") {
      findings.push(
        finding(`calc-${block.rate}`, "計算", "error", "calc.mismatch", {
          data: {
            rate: `${block.rate}%`,
            declared: check.declared === null ? "" : n(check.declared),
            expected: check.candidates ? n(check.candidates.floor) : "",
            expectedCeil: check.candidates ? n(check.candidates.ceil) : "",
            gap: check.gap === null ? "" : n(check.gap),
          },
        }),
      );
    }
  }

  // ── 計算チェック: 合計 ──────────────────────────────────────
  const sums = sumBlocks(parsed.blocks);
  if (parsed.total !== null && sums.gross !== null && parsed.total !== sums.gross) {
    findings.push(
      finding("calc-total", "計算", "warning", "calc.totalMismatch", {
        data: { printed: n(parsed.total), computed: n(sums.gross), gap: n(parsed.total - sums.gross) },
      }),
    );
  }

  const errors = findings.filter((f) => f.status === "error").length;
  const warnings = findings.filter((f) => f.status === "warning").length;

  return { kind, findings, errors, warnings, compliant: errors === 0 };
}
