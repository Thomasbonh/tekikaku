import type { RateBlock, TaxRate } from "./types";

/**
 * 消費税額の計算と端数処理.
 *
 * The rule that catches people out: under the Invoice System, rounding is
 * done ONCE PER TAX RATE on the whole invoice (税率ごとに1回の端数処理).
 * Rounding each line item and adding the results up is not allowed, and it
 * produces a total that is off by a few yen — which is exactly what the
 * mismatch detected here usually means.
 *
 * The direction of rounding is left to the business (切捨て / 切上げ /
 * 四捨五入), so any of the three is accepted.
 */

export type RoundingMethod = "floor" | "ceil" | "round";

export interface TaxCandidates {
  floor: number;
  ceil: number;
  round: number;
}

/** 税抜金額 → 消費税額 */
export function taxFromNet(net: number, rate: TaxRate): TaxCandidates {
  const exact = (net * rate) / 100;
  return { floor: Math.floor(exact), ceil: Math.ceil(exact), round: Math.round(exact) };
}

/** 税込金額 → 内税の消費税額 */
export function taxFromGross(gross: number, rate: TaxRate): TaxCandidates {
  const exact = (gross * rate) / (100 + rate);
  return { floor: Math.floor(exact), ceil: Math.ceil(exact), round: Math.round(exact) };
}

export interface BlockCheck {
  rate: TaxRate;
  declared: number | null;
  candidates: TaxCandidates | null;
  /** Which rounding method matches the declared amount, if any. */
  method: RoundingMethod | null;
  /** declared − closest candidate; 0 when consistent. */
  gap: number | null;
  status: "ok" | "mismatch" | "unknown";
}

export function checkBlock(block: RateBlock): BlockCheck {
  const { rate, net, gross, tax } = block;

  const candidates =
    typeof net === "number"
      ? taxFromNet(net, rate)
      : typeof gross === "number"
        ? taxFromGross(gross, rate)
        : null;

  if (candidates === null || typeof tax !== "number") {
    return { rate, declared: tax ?? null, candidates, method: null, gap: null, status: "unknown" };
  }

  const entries: [RoundingMethod, number][] = [
    ["floor", candidates.floor],
    ["ceil", candidates.ceil],
    ["round", candidates.round],
  ];

  const exact = entries.find(([, v]) => v === tax);
  if (exact) {
    return { rate, declared: tax, candidates, method: exact[0], gap: 0, status: "ok" };
  }

  let gap = Infinity;
  for (const [, v] of entries) {
    if (Math.abs(tax - v) < Math.abs(gap)) gap = tax - v;
  }

  return { rate, declared: tax, candidates, method: null, gap, status: "mismatch" };
}

/** Sum of every block, used to cross-check the invoice total. */
export function sumBlocks(blocks: RateBlock[]): { net: number | null; tax: number | null; gross: number | null } {
  let net = 0;
  let tax = 0;
  let gross = 0;
  let hasNet = false;
  let hasTax = false;
  let hasGross = false;

  for (const b of blocks) {
    if (typeof b.net === "number") {
      net += b.net;
      hasNet = true;
    }
    if (typeof b.tax === "number") {
      tax += b.tax;
      hasTax = true;
    }
    if (typeof b.gross === "number") {
      gross += b.gross;
      hasGross = true;
    } else if (typeof b.net === "number" && typeof b.tax === "number") {
      gross += b.net + b.tax;
      hasGross = true;
    }
  }

  return {
    net: hasNet ? net : null,
    tax: hasTax ? tax : null,
    gross: hasGross ? gross : null,
  };
}

export function formatYen(n: number): string {
  return `¥${n.toLocaleString("ja-JP")}`;
}
