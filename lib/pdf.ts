import { extractText, getDocumentProxy } from "unpdf";

/**
 * Reads the text layer out of a PDF invoice.
 *
 * Nothing here understands invoices: it turns bytes into the text the parser
 * already knows how to read, and names the reason when it cannot. A scanned
 * invoice — very common in Japan, where paper still arrives by post and gets
 * photographed — has no text layer at all, and must be refused with a reason
 * rather than parsed into an empty document.
 */

export type ReadFailure =
  | "not-a-pdf"
  | "empty-document"
  | "too-large"
  | "no-text-layer"
  | "unreadable";

export type ReadResult =
  | { ok: true; text: string; pageCount: number }
  | { ok: false; reason: ReadFailure };

/** Vercel's request body limit is 4.5 MB; stay under it with room to spare. */
export const MAX_PDF_BYTES = 4 * 1024 * 1024;

/** `%PDF` — the only four bytes every PDF starts with. */
function looksLikePdf(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 4 &&
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46
  );
}

/**
 * A text layer that holds only a handful of characters is not a text layer:
 * scanners routinely embed a page number or a stray OCR fragment, and letting
 * that through would hand the parser an empty document and blame the invoice.
 */
const MIN_USEFUL_CHARS = 20;

export async function readPdf(bytes: Uint8Array): Promise<ReadResult> {
  if (bytes.length === 0) return { ok: false, reason: "empty-document" };
  if (bytes.length > MAX_PDF_BYTES) return { ok: false, reason: "too-large" };
  if (!looksLikePdf(bytes)) return { ok: false, reason: "not-a-pdf" };

  try {
    const pdf = await getDocumentProxy(bytes);
    const { text, totalPages } = await extractText(pdf, { mergePages: true });
    const merged = Array.isArray(text) ? text.join("\n") : text;

    if (merged.replace(/\s/g, "").length < MIN_USEFUL_CHARS) {
      return { ok: false, reason: "no-text-layer" };
    }

    return { ok: true, text: tidy(merged), pageCount: totalPages };
  } catch {
    return { ok: false, reason: "unreadable" };
  }
}

/**
 * pdf.js emits text in drawing order, which on an invoice means a table comes
 * out as a run of cells. Collapse the runs of spaces it inserts, drop the
 * blank lines, and leave the rest alone — the parser works line by line and
 * is tolerant of spacing, not of invented line breaks.
 */
function tidy(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t ]+/g, " ").trim())
    .filter((line) => line.length > 0)
    .join("\n");
}
