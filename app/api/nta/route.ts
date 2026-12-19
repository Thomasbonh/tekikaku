import {
  NTA_ATTRIBUTION,
  NTA_HOSTS,
  type NtaEnvironment,
  buildNumUrl,
  buildValidUrl,
  describeNtaStatus,
  parseNtaError,
  parseNtaJson,
  publishedName,
  recordFor,
  registrationStatus,
} from "@/lib/nta";
import { normalizeRegistrationNumber, verifyRegistrationNumber } from "@/lib/number";

/**
 * Proxy to the 国税庁 適格請求書発行事業者公表システム Web-API (see lib/nta.ts
 * for the spec it follows).
 *
 * Why a server route at all: the application ID must not reach the browser,
 * and the API does not serve CORS headers.
 *
 *   GET /api/nta?number=T…            → /1/num   (latest published record)
 *   GET /api/nta?number=T…&date=Y-M-D → /1/valid (record in force that day)
 *
 * The date is the invoice's 取引年月日: what matters for 仕入税額控除 is
 * whether the issuer was registered when the transaction happened, not today.
 *
 * Configuration (all optional — without NTA_APP_ID the app runs offline):
 *
 *   NTA_APP_ID    アプリケーションID (13 digits). Free, but issued only after
 *                 a registration and a review by the NTA.
 *   NTA_API_ENV   "production" (default) or "verification" for the 検証環境,
 *                 which answers with fictitious sample data.
 *   NTA_API_BASE  full override of the host, for tests or a proxy.
 *
 * The API's terms of use require NTA_ATTRIBUTION to be shown with the data;
 * it is returned with every result and the UI renders it.
 */

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

function environment(): NtaEnvironment {
  return process.env.NTA_API_ENV === "verification" ? "verification" : "production";
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const raw = url.searchParams.get("number");
  const date = url.searchParams.get("date");
  const env = environment();

  // The 検証環境's sample numbers (e.g. T8040001999011) are fictitious and do
  // not carry a valid check digit, so there only the T + 13 digits format is
  // enforced. Against the real register, a number that fails the check digit
  // cannot exist and is rejected before spending a request on it.
  const verdict = verifyRegistrationNumber(raw);
  const formatOnly =
    env === "verification" && !verdict.ok && verdict.reason === "bad-check-digit";
  if (!verdict.ok && !formatOnly) {
    return Response.json(
      { ok: false, error: "invalid-number", reason: verdict.reason },
      { status: 400 },
    );
  }
  const number = verdict.ok ? verdict.normalized : normalizeRegistrationNumber(raw ?? "");

  if (date !== null && !ISO_DAY.test(date)) {
    return Response.json({ ok: false, error: "invalid-date" }, { status: 400 });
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

  const base = process.env.NTA_API_BASE || NTA_HOSTS[env];
  const target = date
    ? buildValidUrl({ base, appId, numbers: [number], day: date })
    : buildNumUrl({ base, appId, numbers: [number] });
  const endpoint = date ? "valid" : "num";

  let upstream: Response;
  try {
    upstream = await fetch(target, {
      headers: { Accept: "application/json" },
      // The register is updated daily at most.
      next: { revalidate: 3600 },
    });
  } catch (error) {
    return Response.json(
      { ok: false, configured: true, error: "fetch-failed", detail: String(error) },
      { status: 502 },
    );
  }

  const body = await upstream.text();

  if (!upstream.ok) {
    const { code, message } = parseNtaError(body);
    return Response.json(
      {
        ok: false,
        configured: true,
        error: "upstream",
        status: upstream.status,
        meaning: describeNtaStatus(upstream.status),
        code,
        message: message.slice(0, 300),
      },
      { status: 502 },
    );
  }

  let parsed;
  try {
    parsed = parseNtaJson(body);
  } catch {
    return Response.json(
      { ok: false, configured: true, error: "unexpected-body", body: body.slice(0, 500) },
      { status: 502 },
    );
  }

  const record = recordFor(parsed, number);
  const result = registrationStatus(record, date);

  return Response.json({
    ok: true,
    configured: true,
    environment: env,
    endpoint,
    number,
    checkDigitSkipped: formatOnly,
    status: result.status,
    asOf: result.asOf,
    name: record ? publishedName(record) : null,
    registrationDate: record?.registrationDate || null,
    expireDate: record?.expireDate || null,
    disposalDate: record?.disposalDate || null,
    lastUpdateDate: parsed.lastUpdateDate,
    record,
    attribution: NTA_ATTRIBUTION,
  });
}
