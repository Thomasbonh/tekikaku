import { describe, expect, it } from "vitest";
import { isBeforeInvoiceSystem, parseJapaneseDate } from "../era";

describe("parseJapaneseDate — 和暦", () => {
  it("令和7年3月31日 → 2025-03-31", () => {
    expect(parseJapaneseDate("発行日：令和7年3月31日")?.iso).toBe("2025-03-31");
  });

  it("令和元年 is year 1", () => {
    expect(parseJapaneseDate("令和元年5月1日")?.iso).toBe("2019-05-01");
  });

  it("平成31年4月30日 → 2019-04-30", () => {
    expect(parseJapaneseDate("平成31年4月30日")?.iso).toBe("2019-04-30");
  });

  it("accepts the R / H abbreviations", () => {
    expect(parseJapaneseDate("R7年10月1日")?.iso).toBe("2025-10-01");
    expect(parseJapaneseDate("H30年1月9日")?.iso).toBe("2018-01-09");
  });

  it("accepts full-width digits", () => {
    expect(parseJapaneseDate("令和７年３月３１日")?.iso).toBe("2025-03-31");
  });

  it("keeps the era it was written in", () => {
    const d = parseJapaneseDate("令和7年3月31日");
    expect(d?.format).toBe("wareki");
    expect(d?.era).toBe("令和");
    expect(d?.eraYear).toBe(7);
  });
});

describe("parseJapaneseDate — 西暦", () => {
  it("2025年10月15日 → 2025-10-15", () => {
    expect(parseJapaneseDate("取引年月日：2025年10月15日")?.iso).toBe("2025-10-15");
  });

  it("accepts slashes and hyphens", () => {
    expect(parseJapaneseDate("2025/10/15")?.iso).toBe("2025-10-15");
    expect(parseJapaneseDate("2025-10-15")?.iso).toBe("2025-10-15");
  });

  it("prefers 和暦 when both appear", () => {
    expect(parseJapaneseDate("令和7年3月31日（2025年3月31日）")?.format).toBe("wareki");
  });
});

describe("parseJapaneseDate — rejections", () => {
  it("returns null when there is no date", () => {
    expect(parseJapaneseDate("合計 110,000円")).toBeNull();
  });

  it("rejects a day that does not exist", () => {
    expect(parseJapaneseDate("2025年2月30日")).toBeNull();
  });
});

describe("isBeforeInvoiceSystem", () => {
  it("2023-09-30 is before the system started", () => {
    expect(isBeforeInvoiceSystem("2023-09-30")).toBe(true);
  });

  it("2023-10-01 is the first day", () => {
    expect(isBeforeInvoiceSystem("2023-10-01")).toBe(false);
  });
});
