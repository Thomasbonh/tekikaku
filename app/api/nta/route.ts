import { verifyRegistrationNumber } from "@/lib/number";

/**
 * Proxy to the 国税庁 適格請求書発行事業者公表システム Web-API.
 *
 * Why a server route at all: the NTA API needs an application ID, which must
 * not reach the browser, and it does not serve CORS headers.
 *
 * Status: the application ID is issued free of charge, but only after a
 * two-step registration and a review by the 軽減税率・インボイス制度対応室
 * (reckon on one week to a month). Until one is configured, the app runs
 * fully offline — format and check-digit verification need no API at all.
 *
 * The exact request shape (path, parameter names, `type` values) is specified
 * in the NTA's 第二編 PDF:
 *   https://www.invoice-kohyo.nta.go.jp/files/k-web-api-kinou.pdf
 * It is not published as HTML, so every piece of it is overridable by env var
 * rather than hard-coded on a guess:
 *
 *   NTA_APP_ID        the application ID (required to enable lookups)
 *   NTA_API_BASE      default https://api.invoice-kohyo.nta.go.jp
 *   NTA_API_VERSION   default 1
 *   NTA_API_TYPE      response format code, default 21
 *
 * Note: the NTA's terms require any public service built on this data to
 * display a notice saying the National Tax Agency does not guarantee it.
 * See NTA_ATTRIBUTION below; the UI renders it with every lookup result.
 */

export const NTA_ATTRIBUTION =
  "このサービスは、適格請求書発行事業者公表システムWeb-API機能を利用して取得した情報をもとに作成しているが、サービスの内容は国税庁によって保証されたものではない。";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = url.searchParams.get("number");

  const verdict = verifyRegistrationNumber(raw);
  if (!verdict.ok) {
    return Response.json(
      { ok: false, error: "invalid-number", reason: verdict.reason },
      { status: 400 },
    );
  }

  const appId = process.env.NTA_APP_ID;
  if (!appId) {
    return Response.json(
      {
        ok: false,
        configured: false,
        error: "no-app-id",
        hint: "Set NTA_APP_ID to enable live lookups. Offline checks still run.",
      },
      { status: 503 },
    );
  }

  const base = process.env.NTA_API_BASE ?? "https://api.invoice-kohyo.nta.go.jp";
  const version = process.env.NTA_API_VERSION ?? "1";
  const type = process.env.NTA_API_TYPE ?? "21";

  const target = new URL(`${base.replace(/\/$/, "")}/${version}/num`);
  target.searchParams.set("id", appId);
  target.searchParams.set("number", verdict.digits);
  target.searchParams.set("type", type);

  try {
    const upstream = await fetch(target, {
      headers: { Accept: "application/json, application/xml;q=0.9, */*;q=0.8" },
      // The published register changes daily at most.
      next: { revalidate: 3600 },
    });

    const body = await upstream.text();

    if (!upstream.ok) {
      return Response.json(
        { ok: false, configured: true, error: "upstream", status: upstream.status, body: body.slice(0, 500) },
        { status: 502 },
      );
    }

    const contentType = upstream.headers.get("content-type") ?? "";
    const payload = contentType.includes("json") ? safeJson(body) : null;

    return Response.json({
      ok: true,
      configured: true,
      number: verdict.normalized,
      contentType,
      data: payload,
      // Keep the raw body when it is not JSON: the first real response is how
      // you find out what the PDF actually meant.
      raw: payload === null ? body.slice(0, 4000) : undefined,
      attribution: NTA_ATTRIBUTION,
    });
  } catch (error) {
    return Response.json(
      { ok: false, configured: true, error: "fetch-failed", detail: String(error) },
      { status: 502 },
    );
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
