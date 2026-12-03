import { describe, expect, it } from "vitest";
import {
  computeCheckDigit,
  findRegistrationNumbers,
  normalizeRegistrationNumber,
  verifyRegistrationNumber,
} from "../number";

describe("computeCheckDigit — 国税庁 published examples", () => {
  it("7000012050002: base 000012050002 → 7", () => {
    expect(computeCheckDigit("000012050002")).toBe(7);
  });

  it("base 012401043351 → 2", () => {
    expect(computeCheckDigit("012401043351")).toBe(2);
  });

  it("rejects anything that is not 12 digits", () => {
    expect(() => computeCheckDigit("12345")).toThrow();
    expect(() => computeCheckDigit("00001205000x")).toThrow();
  });

  it("never produces 0 (the formula yields 1–9)", () => {
    for (let i = 0; i < 500; i++) {
      const base = String(Math.floor(Math.random() * 1e12)).padStart(12, "0");
      const cd = computeCheckDigit(base);
      expect(cd).toBeGreaterThanOrEqual(1);
      expect(cd).toBeLessThanOrEqual(9);
    }
  });
});

describe("normalizeRegistrationNumber", () => {
  it("converts full-width digits and the full-width T", () => {
    expect(normalizeRegistrationNumber("Ｔ７００００１２０５０００２")).toBe("T7000012050002");
  });

  it("strips spaces, ideographic spaces and every kind of dash", () => {
    expect(normalizeRegistrationNumber("T 7000-0120-5000 2")).toBe("T7000012050002");
    expect(normalizeRegistrationNumber("T　7000012050002")).toBe("T7000012050002");
  });
});

describe("verifyRegistrationNumber", () => {
  it("accepts a valid number", () => {
    const r = verifyRegistrationNumber("T7000012050002");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.checkDigit).toBe(7);
  });

  it("accepts it however it was typed", () => {
    expect(verifyRegistrationNumber("ｔ　7000-0120-50002").ok).toBe(true);
  });

  it("rejects a wrong check digit and says what it should have been", () => {
    const r = verifyRegistrationNumber("T6010001008697");
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.reason).toBe("bad-check-digit");
      expect(r.expected).toBe(5);
    }
  });

  it("rejects a number with no T prefix", () => {
    const r = verifyRegistrationNumber("7000012050002");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("no-t-prefix");
  });

  it("rejects the wrong number of digits", () => {
    const r = verifyRegistrationNumber("T700001205000");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("wrong-length");
  });

  it("reports an empty input as missing", () => {
    expect(verifyRegistrationNumber("").ok).toBe(false);
    expect(verifyRegistrationNumber(null).ok).toBe(false);
  });
});

describe("findRegistrationNumbers", () => {
  it("finds a number inside a line of prose", () => {
    expect(findRegistrationNumbers("登録番号：T5010001008697　東京都")).toEqual([
      "T5010001008697",
    ]);
  });

  it("finds one written with separators", () => {
    expect(findRegistrationNumbers("登録番号 T 5010-0010-08697")).toEqual(["T5010001008697"]);
  });

  it("returns an empty list when there is none", () => {
    expect(findRegistrationNumbers("請求書\n合計 1,000円")).toEqual([]);
  });
});
