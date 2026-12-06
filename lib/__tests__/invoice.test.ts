import { describe, expect, it } from "vitest";
import { parseInvoice } from "../parse";
import { SAMPLES, sampleById } from "../samples";
import { checkBlock, taxFromGross, taxFromNet } from "../tax";
import { validateInvoice } from "../validate";

function run(id: string) {
  const sample = sampleById(id)!;
  const parsed = parseInvoice(sample.text);
  return { sample, parsed, result: validateInvoice(parsed, sample.kind) };
}

describe("tax arithmetic", () => {
  it("computes 消費税 from a 税抜 amount", () => {
    expect(taxFromNet(100_000, 10).round).toBe(10_000);
    expect(taxFromNet(12_000, 8).round).toBe(960);
  });

  it("computes 内税 from a 税込 amount", () => {
    expect(taxFromGross(110_000, 10).round).toBe(10_000);
    expect(taxFromGross(1_080, 8).round).toBe(80);
  });

  it("accepts any of the three rounding directions", () => {
    // 99,999 × 10% = 9,999.9
    expect(checkBlock({ rate: 10, net: 99_999, tax: 9_999 }).status).toBe("ok"); // 切捨て
    expect(checkBlock({ rate: 10, net: 99_999, tax: 10_000 }).status).toBe("ok"); // 切上げ
  });

  it("flags per-line rounding, which inflates the tax", () => {
    // 33,333 × 3 lines rounded up individually = 10,002 instead of 10,000
    const check = checkBlock({ rate: 10, net: 99_999, tax: 10_002 });
    expect(check.status).toBe("mismatch");
    expect(check.gap).toBe(2);
  });

  it("says nothing when there is nothing to compare", () => {
    expect(checkBlock({ rate: 10, net: 99_999 }).status).toBe("unknown");
  });
});

describe("parseInvoice — standard invoice", () => {
  const { parsed } = run("standard-ok");

  it("reads the registration number", () => {
    expect(parsed.registrationNumber).toBe("T5010001008697");
  });

  it("reads issuer and recipient without confusing them", () => {
    expect(parsed.issuer).toContain("シズカ工房");
    expect(parsed.recipient).toContain("みどり商事");
  });

  it("reads a 和暦 date", () => {
    expect(parsed.date?.iso).toBe("2025-03-31");
  });

  it("reads the per-rate block", () => {
    expect(parsed.blocks).toEqual([{ rate: 10, net: 100_000, tax: 10_000 }]);
  });

  it("reads the total", () => {
    expect(parsed.total).toBe(110_000);
  });
});

describe("parseInvoice — mixed rates", () => {
  const { parsed } = run("mixed-ok");

  it("separates the 8% and 10% blocks", () => {
    expect(parsed.blocks).toEqual([
      { rate: 10, net: 8_000, tax: 800 },
      { rate: 8, net: 12_000, tax: 960 },
    ]);
  });

  it("sees that reduced-rate items are flagged", () => {
    expect(parsed.reducedRateMarked).toBe(true);
  });
});

describe("validateInvoice", () => {
  it("passes a compliant standard invoice", () => {
    const { result } = run("standard-ok");
    expect(result.compliant).toBe(true);
    expect(result.errors).toBe(0);
  });

  it("passes a compliant mixed-rate invoice", () => {
    const { result } = run("mixed-ok");
    expect(result.compliant).toBe(true);
  });

  it("catches a bad check digit and a missing recipient", () => {
    const { result } = run("bad-number");
    expect(result.compliant).toBe(false);
    const ids = result.findings.filter((f) => f.status === "error").map((f) => f.id);
    expect(ids).toContain("registration");
    expect(ids).toContain("recipient");
  });

  it("catches tax rounded per line", () => {
    const { result } = run("rounding");
    const calc = result.findings.find((f) => f.id === "calc-10");
    expect(calc?.status).toBe("error");
    expect(calc?.data?.gap).toBe("2");
  });

  it("does not demand a recipient on a simplified invoice", () => {
    const { result } = run("simplified");
    const recipient = result.findings.find((f) => f.id === "recipient");
    expect(recipient?.status).toBe("ok");
    expect(result.compliant).toBe(true);
  });

  it("demands a recipient once the same receipt is judged as a standard invoice", () => {
    const parsed = parseInvoice(sampleById("simplified")!.text);
    const strict = validateInvoice(parsed, "standard");
    expect(strict.findings.find((f) => f.id === "recipient")?.status).toBe("error");
  });

  it("always reports on all six particulars", () => {
    for (const sample of SAMPLES) {
      const result = validateInvoice(parseInvoice(sample.text), sample.kind);
      for (const id of ["issuer", "registration", "date", "items", "rate-blocks", "tax-amount", "recipient"]) {
        expect(result.findings.some((f) => f.id === id)).toBe(true);
      }
    }
  });

  it("matches the outcome each sample advertises", () => {
    for (const sample of SAMPLES) {
      const result = validateInvoice(parseInvoice(sample.text), sample.kind);
      expect(result.compliant, sample.id).toBe(sample.expected === "pass");
    }
  });
});

describe("parseInvoice - text as PDF extraction actually produces it", () => {
  // Printing this project's own sample through Chrome and extracting the text
  // gives Kangxi radicals where the ideographs should be: U+2F47 for HI,
  // U+2F49 for TSUKI, U+2FA6 for KIN. The lines below are that output, verbatim,
  // and they are the reason parseInvoice normalises with NFKC.
  const fromPdf = [
    "請求書",
    "みどり商事 株式会社 御中",
    "請求⽇: 令和7年3⽉31⽇",
    "株式会社シズカ工房",
    "登録番号: T5010001008697",
    "品目 数量 単価 ⾦額",
    "ウェブサイト デザイン制作 1 80,000 80,000",
    "10%対象 (税抜) 100,000 消費税額 10,000",
    "合計 110,000",
  ].join("\n");

  it("reads the date through a Kangxi radical", () => {
    expect(parseInvoice(fromPdf).date?.iso).toBe("2025-03-31");
  });

  it("still finds issuer, recipient and registration number", () => {
    const parsed = parseInvoice(fromPdf);
    expect(parsed.registrationNumber).toBe("T5010001008697");
    expect(parsed.issuer).toContain("シズカ工房");
    expect(parsed.recipient).toContain("みどり商事");
  });

  it("validates the particulars it could not have matched before", () => {
    const result = validateInvoice(parseInvoice(fromPdf), "standard");
    expect(result.findings.find((f) => f.id === "date")?.status).toBe("ok");
    expect(result.findings.find((f) => f.id === "registration")?.status).toBe("ok");
  });

  it("recognises the single-character company mark, which NFKC expands", () => {
    const parsed = parseInvoice(
      ["㈱シズカ工房", "登録番号: T5010001008697", "みどり商事 御中", "合計 110,000"].join("\n"),
    );
    expect(parsed.issuer).toContain("(株)シズカ工房");
  });
});
