import { describe, expect, it } from "vitest";
import { MAX_PDF_BYTES, readPdf } from "../pdf";
import { parseInvoice } from "../parse";

/**
 * Builds a real, minimal PDF around one content stream. Writing it here rather
 * than committing a binary keeps the test readable: what a PDF is, and what
 * "has a text layer" means, are both visible in the source.
 */
function buildPdf(contentStream: string): Uint8Array {
  const objects = [
    "1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj",
    "2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj",
    "3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]" +
      "/Resources<</Font<</F1 5 0 R>>>>/Contents 4 0 R>>endobj",
    `4 0 obj<</Length ${contentStream.length}>>stream\n${contentStream}\nendstream endobj`,
    "5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const object of objects) {
    offsets.push(pdf.length);
    pdf += object + "\n";
  }
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  pdf += `trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;

  return Uint8Array.from(pdf, (c) => c.charCodeAt(0) & 0xff);
}

const line = (text: string, y: number) => `BT /F1 12 Tf 50 ${y} Td (${text}) Tj ET`;

describe("readPdf", () => {
  it("reads the text layer and reports the page count", async () => {
    const result = await readPdf(buildPdf(line("Invoice T5010001008697", 800)));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.pageCount).toBe(1);
    expect(result.text).toContain("T5010001008697");
  });

  it("hands the parser text it can actually read", async () => {
    // The fixture is built with Helvetica, so it carries no Japanese: a CJK
    // font would need a CID-keyed embedding and would hide the extraction
    // rather than test it. What this pins is the handover - one line per text
    // object, in order, which is the shape the parser works on.
    const result = await readPdf(
      buildPdf(
        [line("Toroku Bango T5010001008697", 800), line("10% 100,000 10,000", 780)].join("\n"),
      ),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.text.split("\n")).toHaveLength(2);

    const parsed = parseInvoice(result.text);
    expect(parsed.registrationNumber).toBe("T5010001008697");
    // No 消費税 label in a Latin-only fixture, so only the base amount is placed:
    // the parser records what the line says and nothing more.
    expect(parsed.blocks).toEqual([{ rate: 10, net: 100_000 }]);
  });

  it("refuses a scan instead of parsing it into nothing", async () => {
    // A scanned invoice is an image on a page: a valid PDF with no text to read.
    // Silently returning an empty document would blame the invoice for the
    // reader's limitation.
    const result = await readPdf(buildPdf("0 0 0 rg 50 50 100 100 re f"));
    expect(result).toEqual({ ok: false, reason: "no-text-layer" });
  });

  it("treats a stray fragment as no text layer at all", async () => {
    const result = await readPdf(buildPdf(line("1", 800)));
    expect(result).toEqual({ ok: false, reason: "no-text-layer" });
  });

  it("refuses something that is not a PDF", async () => {
    const bytes = new TextEncoder().encode("Invoice text, pasted into a file. T5010001008697");
    expect(await readPdf(bytes)).toEqual({ ok: false, reason: "not-a-pdf" });
  });

  it("refuses an empty upload", async () => {
    expect(await readPdf(new Uint8Array())).toEqual({ ok: false, reason: "empty-document" });
  });

  it("refuses a file over the size limit before reading it", async () => {
    const tooBig = new Uint8Array(MAX_PDF_BYTES + 1);
    tooBig.set([0x25, 0x50, 0x44, 0x46]);
    expect(await readPdf(tooBig)).toEqual({ ok: false, reason: "too-large" });
  });

  it("names a reason rather than throwing on a damaged PDF", async () => {
    const damaged = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x00]);
    const result = await readPdf(damaged);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(["unreadable", "no-text-layer"]).toContain(result.reason);
  });
});
