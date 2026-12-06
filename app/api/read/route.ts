import { MAX_PDF_BYTES, readPdf } from "@/lib/pdf";

/**
 * Turns an uploaded PDF into the text the checker reads.
 *
 * Why a server route: pdf.js is a large dependency and the extraction is the
 * one part of this app that is not pure arithmetic. The file is read for one
 * request and discarded — nothing is written to disk and nothing is logged.
 *
 * No `runtime` segment config here: with `cacheComponents` enabled, Next 16
 * rejects it, and route handlers already run on Node, which pdf.js needs.
 */

export async function POST(request: Request) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return Response.json({ ok: false, reason: "unreadable" }, { status: 400 });
  }

  const file = form.get("file");
  if (!(file instanceof File)) {
    return Response.json({ ok: false, reason: "empty-document" }, { status: 400 });
  }
  if (file.size > MAX_PDF_BYTES) {
    return Response.json({ ok: false, reason: "too-large" }, { status: 413 });
  }

  const result = await readPdf(new Uint8Array(await file.arrayBuffer()));

  if (!result.ok) {
    return Response.json(result, { status: result.reason === "too-large" ? 413 : 422 });
  }

  return Response.json({
    ok: true,
    text: result.text,
    pageCount: result.pageCount,
    name: file.name,
  });
}
