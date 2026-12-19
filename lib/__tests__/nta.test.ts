import { describe, expect, it } from "vitest";
import {
  NTA_HOSTS,
  buildNumUrl,
  buildValidUrl,
  parseNtaError,
  parseNtaJson,
  publishedName,
  recordFor,
  registrationStatus,
} from "../nta";

/**
 * Fixtures copied from the NTA's own spec (k-web-api-kinou.pdf, 第二編):
 * the sample responses printed for ケース３, ケース６ and ケース１２.
 * The "(中略)" parts of ケース６ / １２ are filled in from the CSV versions of
 * the same cases (ケース４ / １０), which the spec prints in full.
 */

// ケース３: /1/num?…&number=T8040001999011&type=21&history=0
const CASE_3 = `{
  "lastUpdateDate" : "2021-11-01",
  "count" : "1",
  "divideNumber" : "1",
  "divideSize" : "1",
  "announcement" : [ {
    "sequenceNumber" : "1",
    "registratedNumber" : "T8040001999011",
    "process" : "01",
    "correct" : "0",
    "kind" : "2",
    "country" : "1",
    "latest" : "1",
    "registrationDate" : "2023-10-01",
    "updateDate" : "2021-11-01",
    "disposalDate" : "",
    "expireDate" : "",
    "address" : "北海道札幌市中央区大通西１０丁目",
    "addressPrefectureCode" : "01",
    "addressCityCode" : "101",
    "addressRequest" : "",
    "addressRequestPrefectureCode" : "",
    "addressRequestCityCode" : "",
    "kana" : "",
    "name" : "株式会社インボイス公表",
    "addressInside" : "",
    "addressInsidePrefectureCode" : "",
    "addressInsideCityCode" : "",
    "tradeName" : "",
    "popularName_previousName" : ""
  }]
}`;

// ケース６: same number, history=1 — the registration, then its expiry.
const CASE_6 = JSON.stringify({
  lastUpdateDate: "2024-11-01",
  count: "2",
  divideNumber: "1",
  divideSize: "1",
  announcement: [
    {
      sequenceNumber: "1",
      registratedNumber: "T8040001999011",
      process: "01",
      correct: "0",
      kind: "2",
      country: "1",
      latest: "0",
      registrationDate: "2023-10-01",
      updateDate: "2021-11-01",
      disposalDate: "",
      expireDate: "",
      address: "北海道札幌市中央区大通西１０丁目",
      name: "株式会社インボイス公表",
    },
    {
      sequenceNumber: "2",
      registratedNumber: "T8040001999011",
      process: "03",
      correct: "0",
      kind: "2",
      country: "1",
      latest: "1",
      registrationDate: "2023-10-01",
      updateDate: "2024-11-01",
      disposalDate: "",
      expireDate: "2024-11-01",
      address: "北海道札幌市中央区大通西１０丁目",
      name: "株式会社インボイス公表",
    },
  ],
});

// ケース１２: /1/valid?…&number=T8040001999011,T8040001999012&day=2023-12-01&type=21
const CASE_12 = JSON.stringify({
  lastUpdateDate: "2021-12-01",
  count: "2",
  divideNumber: "1",
  divideSize: "1",
  announcement: [
    {
      sequenceNumber: "1",
      registratedNumber: "T8040001999011",
      process: "01",
      correct: "0",
      kind: "2",
      country: "1",
      latest: "1",
      registrationDate: "2023-10-01",
      updateDate: "2021-10-01",
      disposalDate: "",
      expireDate: "",
      address: "北海道札幌市中央区大通西１０丁目",
      name: "株式会社インボイス公表",
    },
    {
      sequenceNumber: "2",
      registratedNumber: "T8040001999012",
      process: "01",
      correct: "0",
      kind: "2",
      country: "1",
      latest: "1",
      registrationDate: "2023-10-01",
      updateDate: "2021-12-01",
      disposalDate: "",
      expireDate: "",
      address: "東京都北区王子３丁目２２－１５",
      name: "株式会社インボイス登録",
    },
  ],
});

describe("request URLs — as printed in the spec", () => {
  const base = NTA_HOSTS.production;

  it("production host is web-api.invoice-kohyo.nta.go.jp", () => {
    expect(base).toBe("https://web-api.invoice-kohyo.nta.go.jp");
    expect(NTA_HOSTS.verification).toBe("https://kensyo.invoice-kohyo.nta.go.jp");
  });

  it("ケース３: /1/num with type=21 and history=0", () => {
    const url = buildNumUrl({ base, appId: "APPID", numbers: ["T8040001999011"] });
    expect(url.toString()).toBe(
      "https://web-api.invoice-kohyo.nta.go.jp/1/num?id=APPID&number=T8040001999011&type=21&history=0",
    );
  });

  it("history=1 when asked for", () => {
    const url = buildNumUrl({ base, appId: "X", numbers: ["T8040001999011"], history: true });
    expect(url.searchParams.get("history")).toBe("1");
  });

  it("ケース１２: /1/valid with two numbers and a day", () => {
    const url = buildValidUrl({
      base,
      appId: "APPID",
      numbers: ["T8040001999011", "T8040001999012"],
      day: "2023-12-01",
    });
    expect(url.pathname).toBe("/1/valid");
    expect(url.searchParams.get("number")).toBe("T8040001999011,T8040001999012");
    expect(url.searchParams.get("day")).toBe("2023-12-01");
    expect(url.searchParams.get("type")).toBe("21");
  });

  it("refuses what the API would answer with an error code", () => {
    const eleven = Array.from({ length: 11 }, () => "T8040001999011");
    expect(() => buildNumUrl({ base, appId: "X", numbers: eleven })).toThrow(); // 0002
    expect(() => buildNumUrl({ base, appId: "X", numbers: [] })).toThrow(); // 0001
    expect(() => buildNumUrl({ base, appId: "X", numbers: ["8040001999011"] })).toThrow(); // 0005
    expect(() =>
      buildValidUrl({ base, appId: "X", numbers: ["T8040001999011"], day: "2023/12/01" }),
    ).toThrow(); // 0302
  });

  it("tolerates a trailing slash on the base", () => {
    const url = buildNumUrl({ base: `${base}/`, appId: "X", numbers: ["T8040001999011"] });
    expect(url.pathname).toBe("/1/num");
  });
});

describe("parseNtaJson", () => {
  it("reads ケース３: header and one record, strings turned into numbers where numeric", () => {
    const r = parseNtaJson(CASE_3);
    expect(r).toMatchObject({ lastUpdateDate: "2021-11-01", count: 1, divideNumber: 1, divideSize: 1 });
    expect(r.announcements).toHaveLength(1);
    expect(r.announcements[0]).toMatchObject({
      sequenceNumber: 1,
      registratedNumber: "T8040001999011",
      process: "01",
      kind: "2",
      latest: true,
      registrationDate: "2023-10-01",
      name: "株式会社インボイス公表",
    });
  });

  it("maps popularName_previousName to a plain property", () => {
    const r = parseNtaJson({
      lastUpdateDate: "2024-01-01",
      count: "1",
      announcement: [{ registratedNumber: "T1", popularName_previousName: "旧姓" }],
    });
    expect(r.announcements[0].popularNamePreviousName).toBe("旧姓");
  });

  it("reads a response with no record as an empty list", () => {
    const r = parseNtaJson({ lastUpdateDate: "2024-01-01", count: "0", divideNumber: "1", divideSize: "1" });
    expect(r.count).toBe(0);
    expect(r.announcements).toEqual([]);
  });

  it("refuses something that is not an NTA response", () => {
    expect(() => parseNtaJson('{"hello":"world"}')).toThrow();
    expect(() => parseNtaJson("<html>")).toThrow();
  });
});

describe("recordFor", () => {
  it("picks each number's record out of a multi-number answer (ケース１２)", () => {
    const r = parseNtaJson(CASE_12);
    expect(recordFor(r, "T8040001999012")?.name).toBe("株式会社インボイス登録");
    expect(recordFor(r, "T8040001999011")?.name).toBe("株式会社インボイス公表");
    expect(recordFor(r, "T1234567890123")).toBeNull();
  });

  it("with history, takes the record flagged 最新 (ケース６)", () => {
    const record = recordFor(parseNtaJson(CASE_6), "T8040001999011");
    expect(record?.process).toBe("03");
    expect(record?.expireDate).toBe("2024-11-01");
  });
});

describe("registrationStatus — was the issuer registered on the invoice date?", () => {
  const active = parseNtaJson(CASE_3).announcements[0];
  const expired = recordFor(parseNtaJson(CASE_6), "T8040001999011")!;

  it("registered on and after the registration date", () => {
    expect(registrationStatus(active, "2023-10-01").status).toBe("registered");
    expect(registrationStatus(active, "2025-03-31").status).toBe("registered");
  });

  it("not yet registered the day before", () => {
    expect(registrationStatus(active, "2023-09-30").status).toBe("not-yet-registered");
  });

  it("expired from the 失効年月日 itself, registered the day before", () => {
    expect(registrationStatus(expired, "2024-10-31").status).toBe("registered");
    expect(registrationStatus(expired, "2024-11-01").status).toBe("expired");
  });

  it("revoked from the 取消年月日", () => {
    const revoked = { ...active, process: "04", disposalDate: "2024-06-01" };
    expect(registrationStatus(revoked, "2024-05-31").status).toBe("registered");
    expect(registrationStatus(revoked, "2024-06-01").status).toBe("revoked");
  });

  it("without a date, reports the record's own state", () => {
    expect(registrationStatus(active).status).toBe("registered");
    expect(registrationStatus(expired).status).toBe("expired");
  });

  it("no record means not found", () => {
    expect(registrationStatus(null, "2025-01-01")).toEqual({
      status: "not-found",
      asOf: "2025-01-01",
      record: null,
    });
  });
});

describe("parseNtaError", () => {
  it("finds the 4-digit code (別紙２) and keeps the message", () => {
    expect(parseNtaError('0302,"判定基準日は「YYYY-MM-DD」の形式で指定してください。"')).toEqual({
      code: "0302",
      message: "判定基準日は「YYYY-MM-DD」の形式で指定してください。",
    });
  });

  it("copes with a BOM and a header-less body without a code", () => {
    expect(parseNtaError("\uFEFFsomething went wrong").code).toBeNull();
  });
});

describe("publishedName", () => {
  it("adds the 屋号 a sole proprietor may publish", () => {
    const base = parseNtaJson(CASE_3).announcements[0];
    expect(publishedName(base)).toBe("株式会社インボイス公表");
    expect(publishedName({ ...base, name: "山田太郎", tradeName: "カフェ・シズカ" })).toBe(
      "山田太郎 / カフェ・シズカ",
    );
  });
});
