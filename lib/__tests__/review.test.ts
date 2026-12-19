import { describe, expect, it } from "vitest";
import { parseJapaneseDate } from "../era";
import { findRegistrationNumbers } from "../number";
import { parseInvoice } from "../parse";
import { validateInvoice } from "../validate";

/**
 * Regression tests for defects found in a code review (2026-12-19). Each one
 * failed before its fix.
 */

describe("登録番号 of the wrong length is reported as such, not hidden", () => {
  it("14 digits is not silently cut back to 13", () => {
    expect(findRegistrationNumbers("登録番号：T50100010086971")).toEqual(["T50100010086971"]);
    const result = validateInvoice(parseInvoice("登録番号：T50100010086971"));
    expect(result.findings.find((f) => f.id === "registration")?.message).toBe(
      "registration.wrong-length",
    );
  });

  it("12 digits is a wrong-length number, not a missing one", () => {
    const result = validateInvoice(parseInvoice("株式会社シズカ工房\n登録番号：T501000100869\n合計 110,000"));
    expect(result.findings.find((f) => f.id === "registration")?.message).toBe(
      "registration.wrong-length",
    );
  });

  it("does not borrow digits from the next token to make up 13", () => {
    expect(findRegistrationNumbers("T501000100869 2025年3月31日")).toEqual(["T501000100869"]);
  });

  it("still reads a number split by hyphens or spaces", () => {
    expect(findRegistrationNumbers("T5010-0010-08697")).toEqual(["T5010001008697"]);
    expect(findRegistrationNumbers("T 5 0 1 0 0 0 1 0 0 8 6 9 7")).toEqual(["T5010001008697"]);
    expect(findRegistrationNumbers("T5010001008697 2025年")).toEqual(["T5010001008697"]);
  });

  it("ignores a stray T followed by a short number", () => {
    expect(findRegistrationNumbers("Model T2 / ST 300")).toEqual([]);
  });
});

describe("取引年月日 — dates that cannot exist, and phone numbers", () => {
  it("令和元年4月1日 does not exist: 令和 began on 2019-05-01", () => {
    const d = parseJapaneseDate("令和元年4月1日");
    expect(d?.eraOutOfRange).toBe(true);
  });

  it("平成31年5月1日 does not exist: 平成 ended on 2019-04-30", () => {
    expect(parseJapaneseDate("平成31年5月1日")?.eraOutOfRange).toBe(true);
    expect(parseJapaneseDate("平成31年4月30日")?.eraOutOfRange).toBeFalsy();
  });

  it("令和0年 is not a year", () => {
    expect(parseJapaneseDate("令和0年5月1日")?.eraOutOfRange).toBe(true);
  });

  it("an impossible 和暦 date is a warning, not a pass", () => {
    const parsed = parseInvoice("請求日：令和元年4月1日");
    const finding = validateInvoice(parsed).findings.find((f) => f.id === "date");
    expect(finding?.status).not.toBe("ok");
    expect(finding?.message).toBe("date.eraOutOfRange");
  });

  it("a free-dial number is not read as a date in the year 120", () => {
    expect(parseJapaneseDate("TEL 0120-11-22\n2025年12月1日")?.iso).toBe("2025-12-01");
  });

  it("an invalid first candidate does not hide a valid later one", () => {
    expect(parseJapaneseDate("2025年2月30日 → 2025年3月1日")?.iso).toBe("2025-03-01");
  });
});

describe("③ 取引内容 is not satisfied by an address or a phone number", () => {
  const noItems = `請求書

株式会社みどり商事　御中
発行日：令和7年3月31日

株式会社シズカ工房
登録番号：T5010001008697
東京都渋谷区神宮前1-2-3
TEL 03-1234-5678
〒150-0001

10%対象　100,000円　消費税　10,000円
合計　110,000円`;

  it("finds no item lines", () => {
    expect(parseInvoice(noItems).items).toEqual([]);
  });

  it("so ③ is an error", () => {
    const result = validateInvoice(parseInvoice(noItems));
    expect(result.findings.find((f) => f.id === "items")?.status).toBe("error");
  });

  it("still reads real item lines, with or without 円", () => {
    const parsed = parseInvoice(
      "ウェブサイト デザイン制作費　1式　100,000円\nコーヒー豆 1kg 3200\nブレンドコーヒー　500円",
    );
    expect(parsed.items).toHaveLength(3);
  });
});
