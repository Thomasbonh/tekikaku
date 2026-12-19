/**
 * 国税庁 適格請求書発行事業者公表システム Web-API — request building and
 * response reading, with no I/O so every piece can be tested offline.
 *
 * Source: 「適格請求書発行事業者公表システム Web-API機能 第二編 リクエストの
 * 設定方法及び提供データの内容について」 Ver.1.0, 1.5版, with 別紙１ リソース
 * 定義書 1.5版 and 別紙２ エラーコード一覧:
 *   https://www.invoice-kohyo.nta.go.jp/files/k-web-api-kinou.pdf
 *
 * What the spec defines, and this module follows:
 *
 *   GET https://web-api.invoice-kohyo.nta.go.jp/1/num
 *       ?id=<アプリケーションID 13桁>&number=T…[,T…]&type=21&history=0|1
 *       → the published record(s) for up to 10 numbers
 *
 *   GET https://web-api.invoice-kohyo.nta.go.jp/1/valid
 *       ?id=<アプリケーションID>&number=T…[,T…]&day=YYYY-MM-DD&type=21
 *       → for each number, the record in force on `day` (its latest
 *         registration, revocation or expiry as of that date)
 *
 *   type: 01 CSV, 11 XML, 21 JSON. All JSON values are strings.
 *   Errors: an HTTP status, plus a CSV error code and message for 400s.
 *
 * The verification environment (検証環境) serves fictitious sample data at
 * https://kensyo.invoice-kohyo.nta.go.jp with the same paths and parameters.
 *
 * What the spec does NOT say, and is therefore handled defensively rather
 * than assumed: the response for a well-formed number that is not in the
 * register (treated here as "count 0 / no announcement"), and the exact
 * column layout of the error CSV (the 4-digit code is searched for).
 */

export const NTA_API_VERSION = "1";

export const NTA_HOSTS = {
  production: "https://web-api.invoice-kohyo.nta.go.jp",
  verification: "https://kensyo.invoice-kohyo.nta.go.jp",
} as const;

export type NtaEnvironment = keyof typeof NTA_HOSTS;

/** 応答形式 */
export const NTA_TYPE = { csv: "01", xml: "11", json: "21" } as const;

/** Notice the API terms of use (利用規約) require on any service built on it. */
export const NTA_ATTRIBUTION =
  "このサービスは、適格請求書発行事業者公表システムWeb-API機能を利用して取得した情報をもとに作成しているが、サービスの内容は国税庁によって保証されたものではない。";

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
const NUMBER = /^T\d{13}$/;

interface BaseRequest {
  base: string;
  appId: string;
  /** "T" + 13 digits, at most 10. */
  numbers: string[];
}

function checkNumbers(numbers: string[]): void {
  if (numbers.length === 0 || numbers.length > 10) {
    throw new Error(`the API takes 1 to 10 registration numbers, received ${numbers.length}`);
  }
  for (const n of numbers) {
    if (!NUMBER.test(n)) throw new Error(`"${n}" is not "T" + 13 digits`);
  }
}

function endpoint(base: string, path: "num" | "valid"): URL {
  return new URL(`${base.replace(/\/+$/, "")}/${NTA_API_VERSION}/${path}`);
}

/** 登録番号を指定して情報を取得する機能 (第二編 2.1) */
export function buildNumUrl(req: BaseRequest & { history?: boolean }): URL {
  checkNumbers(req.numbers);
  const url = endpoint(req.base, "num");
  url.searchParams.set("id", req.appId);
  url.searchParams.set("number", req.numbers.join(","));
  url.searchParams.set("type", NTA_TYPE.json);
  url.searchParams.set("history", req.history ? "1" : "0");
  return url;
}

/** 登録番号と日付を指定して情報を取得する機能 (第二編 4.1) */
export function buildValidUrl(req: BaseRequest & { day: string }): URL {
  checkNumbers(req.numbers);
  if (!ISO_DAY.test(req.day)) throw new Error(`day must be YYYY-MM-DD, received "${req.day}"`);
  const url = endpoint(req.base, "valid");
  url.searchParams.set("id", req.appId);
  url.searchParams.set("number", req.numbers.join(","));
  url.searchParams.set("day", req.day);
  url.searchParams.set("type", NTA_TYPE.json);
  return url;
}

// ── Response ────────────────────────────────────────────────────────────────

/** 事業者処理区分 (別紙１ 項番9). 99 削除 never appears in Web-API responses. */
export const PROCESS = {
  "01": "新規",
  "02": "公表内容の変更",
  "03": "登録の失効",
  "04": "登録の取消",
} as const;

/** 人格区分 (項番11) */
export const KIND = { "1": "個人", "2": "法人" } as const;

/** 国内外区分 (項番12) */
export const COUNTRY = {
  "1": "国内事業者",
  "2": "特定国外事業者",
  "3": "特定国外事業者以外の国外事業者",
} as const;

/** One published record (公表情報), field names as in 別紙１. */
export interface NtaAnnouncement {
  sequenceNumber: number;
  registratedNumber: string;
  process: string;
  correct: string;
  kind: string;
  country: string;
  /** 最新履歴: true = 最新情報, false = 過去情報 */
  latest: boolean;
  registrationDate: string;
  updateDate: string;
  /** 取消年月日 — "" when not revoked */
  disposalDate: string;
  /** 失効年月日 — "" when not expired */
  expireDate: string;
  /** 氏名又は名称 */
  name: string;
  kana: string;
  /** 主たる屋号 (sole proprietors only) */
  tradeName: string;
  /** 通称・旧姓 (sole proprietors only) */
  popularNamePreviousName: string;
  /** 本店又は主たる事務所の所在地（法人） */
  address: string;
  /** 本店又は主たる事務所の所在地（公表申出） */
  addressRequest: string;
  /** 国内において行う資産の譲渡等に係る事務所等の所在地 (foreign businesses) */
  addressInside: string;
}

export interface NtaResponse {
  /** 最終更新年月日 — when the public database was last updated */
  lastUpdateDate: string;
  count: number;
  divideNumber: number;
  divideSize: number;
  announcements: NtaAnnouncement[];
}

function str(v: unknown): string {
  return typeof v === "string" ? v : v === undefined || v === null ? "" : String(v);
}

function int(v: unknown): number {
  const n = Number.parseInt(str(v), 10);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Read a JSON response (type=21). Throws on anything that is not the shape
 * the spec documents, rather than passing a half-understood object along.
 */
export function parseNtaJson(body: string | unknown): NtaResponse {
  const data = typeof body === "string" ? JSON.parse(body) : body;
  if (!data || typeof data !== "object" || !("lastUpdateDate" in data)) {
    throw new Error("not an NTA Web-API JSON response (no lastUpdateDate)");
  }
  const d = data as Record<string, unknown>;
  const list = Array.isArray(d.announcement) ? d.announcement : [];

  return {
    lastUpdateDate: str(d.lastUpdateDate),
    count: int(d.count),
    divideNumber: int(d.divideNumber),
    divideSize: int(d.divideSize),
    announcements: list.map((raw): NtaAnnouncement => {
      const a = (raw ?? {}) as Record<string, unknown>;
      return {
        sequenceNumber: int(a.sequenceNumber),
        registratedNumber: str(a.registratedNumber),
        process: str(a.process),
        correct: str(a.correct),
        kind: str(a.kind),
        country: str(a.country),
        latest: str(a.latest) === "1",
        registrationDate: str(a.registrationDate),
        updateDate: str(a.updateDate),
        disposalDate: str(a.disposalDate),
        expireDate: str(a.expireDate),
        name: str(a.name),
        kana: str(a.kana),
        tradeName: str(a.tradeName),
        popularNamePreviousName: str(a.popularName_previousName),
        address: str(a.address),
        addressRequest: str(a.addressRequest),
        addressInside: str(a.addressInside),
      };
    }),
  };
}

/**
 * Error body. The spec says a 400 carries "エラーコード及びエラーメッセージを
 * CSV形式で" but does not lay out the columns, so this looks for the 4-digit
 * code (別紙２: 0001…0702) wherever it sits and keeps the rest as the message.
 */
export function parseNtaError(body: string): { code: string | null; message: string } {
  const firstLine = body.replace(/^\uFEFF/, "").split(/\r?\n/).find((l) => l.trim()) ?? "";
  const cells = firstLine.split(",").map((c) => c.trim().replace(/^"|"$/g, ""));
  const code = cells.find((c) => /^\d{4}$/.test(c)) ?? null;
  const message = cells.filter((c) => c && c !== code).join(" ") || firstLine.trim();
  return { code, message };
}

/** What an HTTP status means for this API (別紙２). */
export function describeNtaStatus(status: number): string {
  switch (status) {
    case 400:
      return "リクエスト条件の誤り";
    case 403:
      return "アプリケーションIDがアクセス制御中";
    case 404:
      return "アプリケーションIDが無効・未登録、または機能が見つからない";
    case 500:
      return "国税庁側のシステムエラー";
    default:
      return `HTTP ${status}`;
  }
}

// ── Interpretation ──────────────────────────────────────────────────────────

export type RegistrationStatus =
  /** a qualified-invoice issuer on that date */
  | "registered"
  /** registration had not yet taken effect on that date */
  | "not-yet-registered"
  /** 登録の失効 on or before that date */
  | "expired"
  /** 登録の取消 on or before that date */
  | "revoked"
  /** the register returned no record for the number */
  | "not-found";

export interface RegistrationVerdict {
  status: RegistrationStatus;
  /** The date the verdict is about (the invoice's 取引年月日), if any. */
  asOf: string | null;
  record: NtaAnnouncement | null;
}

/**
 * Was this business a registered issuer on `asOf`? Reads one record, as
 * returned by /valid for that date (or /num, which gives the latest).
 *
 * 取消年月日 / 失効年月日 are "the date registration lost effect" (別紙１
 * 項番16・17), so on that very day the issuer is no longer registered.
 * Without a date, the record's own state is reported: registered unless it
 * carries a revocation or expiry.
 */
export function registrationStatus(
  record: NtaAnnouncement | null | undefined,
  asOf: string | null = null,
): RegistrationVerdict {
  if (!record) return { status: "not-found", asOf, record: null };

  const lost = (date: string) => date !== "" && (asOf === null || date <= asOf);

  let status: RegistrationStatus = "registered";
  if (asOf !== null && record.registrationDate && asOf < record.registrationDate) {
    status = "not-yet-registered";
  } else if (lost(record.disposalDate)) {
    status = "revoked";
  } else if (lost(record.expireDate)) {
    status = "expired";
  }
  return { status, asOf, record };
}

/** The record for one number in a response that may cover several. */
export function recordFor(response: NtaResponse, number: string): NtaAnnouncement | null {
  const mine = response.announcements.filter((a) => a.registratedNumber === number);
  if (mine.length === 0) return null;
  // With history=1 /num returns every record; the one flagged 最新 wins.
  return mine.find((a) => a.latest) ?? mine[mine.length - 1];
}

/** The name as published, with the trade name a sole proprietor may add. */
export function publishedName(record: NtaAnnouncement): string {
  return [record.name, record.tradeName, record.popularNamePreviousName]
    .filter(Boolean)
    .join(" / ");
}
