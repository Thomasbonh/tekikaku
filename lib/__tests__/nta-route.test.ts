import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "../../app/api/nta/route";

/** The route, end to end, with the NTA's network replaced by a stub. */

const SAMPLE = {
  lastUpdateDate: "2021-11-01",
  count: "1",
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
      updateDate: "2021-11-01",
      disposalDate: "",
      expireDate: "",
      name: "株式会社インボイス公表",
    },
  ],
};

// A real-format number with a valid check digit (see number.test.ts).
const VALID = "T7000012050002";

function call(query: string) {
  return GET(new Request(`http://localhost/api/nta?${query}`));
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("/api/nta without an application ID", () => {
  it("answers 503 and never calls the NTA", async () => {
    vi.stubEnv("NTA_APP_ID", "");
    const res = await call(`number=${VALID}`);
    expect(res.status).toBe(503);
    expect((await res.json()).configured).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still rejects a malformed number first", async () => {
    vi.stubEnv("NTA_APP_ID", "");
    const res = await call("number=T123");
    expect(res.status).toBe(400);
    expect((await res.json()).reason).toBe("wrong-length");
  });
});

describe("/api/nta with an application ID", () => {
  beforeEach(() => {
    vi.stubEnv("NTA_APP_ID", "1234567890123");
    vi.stubEnv("NTA_API_ENV", "");
    vi.stubEnv("NTA_API_BASE", "");
  });

  it("with a date, asks /1/valid on the production host for that day", async () => {
    fetchMock.mockResolvedValue(
      Response.json({ ...SAMPLE, announcement: [{ ...SAMPLE.announcement[0], registratedNumber: VALID }] }),
    );
    const res = await call(`number=${VALID}&date=2025-03-31`);
    const body = await res.json();

    const target = new URL(String(fetchMock.mock.calls[0][0]));
    expect(target.origin).toBe("https://web-api.invoice-kohyo.nta.go.jp");
    expect(target.pathname).toBe("/1/valid");
    expect(target.searchParams.get("id")).toBe("1234567890123");
    expect(target.searchParams.get("day")).toBe("2025-03-31");
    expect(target.searchParams.get("type")).toBe("21");

    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      endpoint: "valid",
      status: "registered",
      asOf: "2025-03-31",
      name: "株式会社インボイス公表",
      registrationDate: "2023-10-01",
    });
    expect(body.attribution).toContain("国税庁によって保証されたものではない");
  });

  it("without a date, asks /1/num", async () => {
    fetchMock.mockResolvedValue(Response.json({ ...SAMPLE, count: "0", announcement: [] }));
    const res = await call(`number=${VALID}`);
    const target = new URL(String(fetchMock.mock.calls[0][0]));
    expect(target.pathname).toBe("/1/num");
    expect(target.searchParams.get("history")).toBe("0");
    expect((await res.json()).status).toBe("not-found");
  });

  it("rejects a number whose check digit is wrong without calling the NTA", async () => {
    const res = await call("number=T8040001999011");
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a date that is not YYYY-MM-DD", async () => {
    const res = await call(`number=${VALID}&date=R7.3.31`);
    expect(res.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("passes the NTA's error code through", async () => {
    fetchMock.mockResolvedValue(
      new Response('0303,"判定基準日は存在しません。存在する日付を指定してください。"', { status: 400 }),
    );
    const res = await call(`number=${VALID}&date=2025-02-28`);
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ error: "upstream", status: 400, code: "0303" });
  });

  it("explains a 404 as an unknown application ID", async () => {
    fetchMock.mockResolvedValue(new Response("", { status: 404 }));
    const body = await (await call(`number=${VALID}`)).json();
    expect(body.meaning).toContain("アプリケーションID");
  });
});

describe("/api/nta against the 検証環境", () => {
  beforeEach(() => {
    vi.stubEnv("NTA_APP_ID", "1234567890123");
    vi.stubEnv("NTA_API_ENV", "verification");
    vi.stubEnv("NTA_API_BASE", "");
  });

  it("accepts the spec's fictitious sample number despite its check digit", async () => {
    fetchMock.mockResolvedValue(Response.json(SAMPLE));
    const res = await call("number=T8040001999011&date=2023-12-01");
    const body = await res.json();

    const target = new URL(String(fetchMock.mock.calls[0][0]));
    expect(target.origin).toBe("https://kensyo.invoice-kohyo.nta.go.jp");
    expect(body).toMatchObject({ ok: true, checkDigitSkipped: true, status: "registered" });
  });
});
