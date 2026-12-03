import type { JapaneseDate } from "./era";

/** 標準税率 10% and 軽減税率 8%. */
export type TaxRate = 8 | 10;

/** One 税率ごとに区分した block of the invoice. */
export interface RateBlock {
  rate: TaxRate;
  /** 税抜対価の額 */
  net?: number;
  /** 税込対価の額 */
  gross?: number;
  /** 消費税額等 as printed on the document */
  tax?: number;
}

/** 適格請求書 (standard) or 適格簡易請求書 (simplified, retail). */
export type InvoiceKind = "standard" | "simplified";

export interface ParsedInvoice {
  registrationNumber: string | null;
  issuer: string | null;
  recipient: string | null;
  date: JapaneseDate | null;
  items: string[];
  blocks: RateBlock[];
  /** Does the document mark which items are 軽減税率対象 (usually "※")? */
  reducedRateMarked: boolean;
  total: number | null;
  raw: string;
}

export type Status = "ok" | "error" | "warning";

export interface Finding {
  /** One of the six mandatory particulars, or an arithmetic check. */
  id: string;
  /** 記載事項①〜⑥, or "計算" */
  label: string;
  status: Status;
  /** i18n key explaining the verdict. */
  message: string;
  /** What was found in the document, quoted back. */
  evidence?: string;
  /** Free-form numbers for the UI to render. */
  data?: Record<string, string | number>;
}

export interface ValidationResult {
  kind: InvoiceKind;
  findings: Finding[];
  errors: number;
  warnings: number;
  compliant: boolean;
}
