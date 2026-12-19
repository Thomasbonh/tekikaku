"use client";

import { useMemo, useRef, useState } from "react";
import { type Lang, t, ui } from "@/lib/i18n";
import { parseInvoice } from "@/lib/parse";
import { SAMPLES } from "@/lib/samples";
import { formatYen } from "@/lib/tax";
import type { Finding, InvoiceKind, ParsedInvoice, ValidationResult } from "@/lib/types";
import { validateInvoice } from "@/lib/validate";

/** What /api/nta returns on success (see app/api/nta/route.ts). */
interface LookupResult {
  status: "registered" | "not-yet-registered" | "expired" | "revoked" | "not-found";
  asOf: string | null;
  name: string | null;
  registrationDate: string | null;
  expireDate: string | null;
  disposalDate: string | null;
  lastUpdateDate: string;
  environment: "production" | "verification";
  attribution: string;
}

interface LookupState {
  status: "idle" | "busy" | "done" | "off" | "error";
  message?: string;
  result?: LookupResult;
}

interface SourceFile {
  name: string;
  pages: number;
}

export default function Page() {
  const [lang, setLang] = useState<Lang>("ja");
  const [text, setText] = useState("");
  const [kind, setKind] = useState<InvoiceKind>("standard");
  const [activeSample, setActiveSample] = useState<string | null>(null);
  const [lookup, setLookup] = useState<LookupState>({ status: "idle" });
  const [source, setSource] = useState<SourceFile | null>(null);
  const [reading, setReading] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);

  const parsed = useMemo(() => (text.trim() ? parseInvoice(text) : null), [text]);
  const result = useMemo(() => (parsed ? validateInvoice(parsed, kind) : null), [parsed, kind]);

  function loadSample(id: string) {
    const sample = SAMPLES.find((s) => s.id === id);
    if (!sample) return;
    setText(sample.text);
    setKind(sample.kind);
    setActiveSample(id);
    setLookup({ status: "idle" });
    setSource(null);
    setReadError(null);
  }

  async function readFile(file: File) {
    setReading(true);
    setReadError(null);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/read", { method: "POST", body });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setReadError(`read.${data.reason ?? "unreadable"}`);
        return;
      }
      setText(data.text);
      setActiveSample(null);
      setLookup({ status: "idle" });
      setSource({ name: data.name, pages: data.pageCount });
    } catch {
      setReadError("read.unreadable");
    } finally {
      setReading(false);
    }
  }

  async function runLookup() {
    if (!parsed?.registrationNumber) return;
    setLookup({ status: "busy" });
    try {
      // Ask about the invoice's own date: registration has to hold on the
      // day of the transaction, not merely today.
      const query = new URLSearchParams({ number: parsed.registrationNumber });
      if (parsed.date) query.set("date", parsed.date.iso);
      const res = await fetch(`/api/nta?${query}`);
      const body = await res.json();
      if (res.status === 503) {
        setLookup({ status: "off", message: ui(lang, "lookupOff") });
      } else if (!res.ok) {
        const detail = [body.status, body.code, body.meaning ?? body.reason ?? body.error]
          .filter(Boolean)
          .join(" · ");
        setLookup({ status: "error", message: `${ui(lang, "lookupFailed")} (${detail})` });
      } else {
        setLookup({ status: "done", result: body as LookupResult });
      }
    } catch (e) {
      setLookup({ status: "error", message: String(e) });
    }
  }

  return (
    <main className="min-h-screen bg-stone-50 text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-baseline justify-between gap-4 px-6 py-5">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">
              {ui(lang, "title")}
              {lang === "en" && (
                <span className="ml-2 font-normal text-stone-400">適格請求書チェッカー</span>
              )}
            </h1>
            <p className="mt-1 text-sm text-stone-600">{ui(lang, "subtitle")}</p>
          </div>
          <div className="flex shrink-0 overflow-hidden rounded-md border border-stone-300 text-sm">
            {(["ja", "en"] as Lang[]).map((l) => (
              <button
                key={l}
                onClick={() => setLang(l)}
                className={`px-3 py-1.5 transition ${
                  lang === l ? "bg-stone-900 text-white" : "bg-white hover:bg-stone-100"
                }`}
              >
                {l === "ja" ? "日本語" : "EN"}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="mx-auto grid max-w-6xl gap-6 px-6 py-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <section className="space-y-5">
          <div>
            <h2 className="mb-2 text-xs font-semibold tracking-widest text-stone-500 uppercase">
              {ui(lang, "samples")}
            </h2>
            <div className="space-y-1.5">
              {SAMPLES.map((s) => (
                <button
                  key={s.id}
                  onClick={() => loadSample(s.id)}
                  className={`block w-full rounded-lg border px-3 py-2 text-left transition ${
                    activeSample === s.id
                      ? "border-stone-900 bg-white shadow-sm"
                      : "border-stone-200 bg-white hover:border-stone-400"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-block h-1.5 w-1.5 shrink-0 rounded-full ${
                        s.expected === "pass" ? "bg-emerald-500" : "bg-red-500"
                      }`}
                    />
                    <span className="text-sm font-medium">{s.title[lang]}</span>
                  </div>
                  <p className="mt-0.5 pl-3.5 text-xs text-stone-500">{s.note[lang]}</p>
                </button>
              ))}
            </div>
          </div>

          <DropZone lang={lang} busy={reading} onFile={readFile} />

          {readError && (
            <p className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
              {ui(lang, readError)}
            </p>
          )}

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-xs font-semibold tracking-widest text-stone-500 uppercase">
                {ui(lang, "paste")}
              </h2>
              {text && (
                <button
                  onClick={() => {
                    setText("");
                    setActiveSample(null);
                    setSource(null);
                    setReadError(null);
                  }}
                  className="text-xs text-stone-500 underline-offset-2 hover:underline"
                >
                  {ui(lang, "clear")}
                </button>
              )}
            </div>
            {source && (
              <p className="mb-1.5 text-xs text-stone-500">
                {ui(lang, "readFrom", { name: source.name, pages: source.pages })}
              </p>
            )}
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setActiveSample(null);
                setSource(null);
              }}
              rows={16}
              spellCheck={false}
              className="w-full resize-y rounded-lg border border-stone-300 bg-white p-3 font-mono text-[13px] leading-relaxed shadow-sm outline-none focus:border-stone-900"
              placeholder={"請求書\n\n株式会社○○　御中\n…"}
            />
          </div>

          <fieldset>
            <legend className="mb-1.5 text-xs font-semibold tracking-widest text-stone-500 uppercase">
              {ui(lang, "kind")}
            </legend>
            <div className="flex gap-2">
              {(["standard", "simplified"] as InvoiceKind[]).map((k) => (
                <button
                  key={k}
                  onClick={() => setKind(k)}
                  className={`rounded-md border px-3 py-1.5 text-sm transition ${
                    kind === k
                      ? "border-stone-900 bg-stone-900 text-white"
                      : "border-stone-300 bg-white hover:bg-stone-100"
                  }`}
                >
                  {ui(lang, k)}
                </button>
              ))}
            </div>
          </fieldset>
        </section>

        <section className="space-y-4">
          {!result || !parsed ? (
            <div className="rounded-lg border border-dashed border-stone-300 bg-white p-10 text-center text-sm text-stone-500">
              {ui(lang, "emptyState")}
            </div>
          ) : (
            <>
              <Verdict lang={lang} result={result} />
              <Extracted lang={lang} parsed={parsed} lookup={lookup} onLookup={runLookup} />
              <Requirements lang={lang} findings={result.findings} />
            </>
          )}
          <p className="px-1 text-[11px] leading-relaxed text-stone-400">{ui(lang, "legalNote")}</p>
        </section>
      </div>
    </main>
  );
}

function DropZone({
  lang,
  busy,
  onFile,
}: {
  lang: Lang;
  busy: boolean;
  onFile: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  function take(files: FileList | null) {
    const file = files?.[0];
    if (file) onFile(file);
  }

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = "";
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          take(e.dataTransfer.files);
        }}
        className={`w-full rounded-lg border border-dashed px-4 py-6 text-center transition disabled:opacity-60 ${
          over ? "border-stone-900 bg-white" : "border-stone-300 bg-white hover:border-stone-400"
        }`}
      >
        <span className="block text-sm font-medium text-stone-700">
          {busy ? ui(lang, "dropBusy") : ui(lang, "dropPdf")}
        </span>
        <span className="mt-1 block text-xs text-stone-500">{ui(lang, "dropHint")}</span>
      </button>
    </div>
  );
}

function Verdict({ lang, result }: { lang: Lang; result: ValidationResult }) {
  const good = result.compliant;
  return (
    <div
      className={`rounded-lg border p-4 ${
        good ? "border-emerald-300 bg-emerald-50" : "border-red-300 bg-red-50"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className={`text-lg ${good ? "text-emerald-700" : "text-red-700"}`}>
          {good ? "✓" : "✕"}
        </span>
        <p className={`font-semibold ${good ? "text-emerald-900" : "text-red-900"}`}>
          {ui(lang, good ? "compliant" : "notCompliant")}
        </p>
      </div>
      {(result.errors > 0 || result.warnings > 0) && (
        <p className="mt-1 pl-7 text-sm text-stone-600">
          {result.errors > 0 && ui(lang, "errorCount", { n: result.errors })}
          {result.errors > 0 && result.warnings > 0 && " · "}
          {result.warnings > 0 && ui(lang, "warningCount", { n: result.warnings })}
        </p>
      )}
    </div>
  );
}

function Extracted({
  lang,
  parsed,
  lookup,
  onLookup,
}: {
  lang: Lang;
  parsed: ParsedInvoice;
  lookup: LookupState;
  onLookup: () => void;
}) {
  const rows: [string, string | null][] = [
    [ui(lang, "issuer"), parsed.issuer],
    [ui(lang, "number"), parsed.registrationNumber],
    [ui(lang, "recipient"), parsed.recipient],
    [ui(lang, "date"), parsed.date ? `${parsed.date.source}（${parsed.date.iso}）` : null],
    [ui(lang, "total"), parsed.total !== null ? formatYen(parsed.total) : null],
  ];

  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="mb-3 text-xs font-semibold tracking-widest text-stone-500 uppercase">
        {ui(lang, "extracted")}
      </h2>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-stone-500">{label}</dt>
            <dd className={value ? "font-medium" : "text-stone-400"}>{value ?? ui(lang, "none")}</dd>
          </div>
        ))}
      </dl>

      {parsed.blocks.length > 0 && (
        <>
          <h3 className="mt-4 mb-2 text-xs font-semibold tracking-widest text-stone-500 uppercase">
            {ui(lang, "rateTable")}
          </h3>
          <table className="w-full border-collapse text-sm tabular-nums">
            <thead>
              <tr className="border-b border-stone-200 text-left text-xs text-stone-500">
                <th className="py-1.5 pr-3 font-medium">{ui(lang, "rate")}</th>
                <th className="py-1.5 pr-3 text-right font-medium">{ui(lang, "net")}</th>
                <th className="py-1.5 pr-3 text-right font-medium">{ui(lang, "gross")}</th>
                <th className="py-1.5 text-right font-medium">{ui(lang, "tax")}</th>
              </tr>
            </thead>
            <tbody>
              {parsed.blocks.map((b) => (
                <tr key={b.rate} className="border-b border-stone-100 last:border-0">
                  <td className="py-1.5 pr-3 font-medium">
                    {b.rate}%
                    {b.rate === 8 && <span className="ml-1 text-xs text-stone-500">軽減</span>}
                  </td>
                  <td className="py-1.5 pr-3 text-right">
                    {typeof b.net === "number" ? formatYen(b.net) : "—"}
                  </td>
                  <td className="py-1.5 pr-3 text-right">
                    {typeof b.gross === "number" ? formatYen(b.gross) : "—"}
                  </td>
                  <td className="py-1.5 text-right">
                    {typeof b.tax === "number" ? formatYen(b.tax) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {parsed.registrationNumber && (
        <div className="mt-4 border-t border-stone-100 pt-3">
          <button
            onClick={onLookup}
            disabled={lookup.status === "busy"}
            className="rounded-md border border-stone-300 px-3 py-1.5 text-xs transition hover:bg-stone-100 disabled:opacity-50"
          >
            {lookup.status === "busy" ? ui(lang, "lookupBusy") : ui(lang, "lookup")}
          </button>
          {lookup.message && (
            <p className="mt-2 text-xs leading-relaxed text-stone-500">{lookup.message}</p>
          )}
          {lookup.status === "done" && lookup.result && (
            <LookupResultView lang={lang} result={lookup.result} issuer={parsed.issuer} />
          )}
        </div>
      )}
    </div>
  );
}

function LookupResultView({
  lang,
  result,
  issuer,
}: {
  lang: Lang;
  result: LookupResult;
  issuer: string | null;
}) {
  const good = result.status === "registered";
  const rows: [string, string | null][] = [
    [ui(lang, "lookupName"), result.name],
    [ui(lang, "lookupOnInvoice"), issuer],
    [ui(lang, "lookupRegistered"), result.registrationDate],
    [ui(lang, "lookupExpired"), result.expireDate],
    [ui(lang, "lookupRevoked"), result.disposalDate],
  ];
  return (
    <div className="mt-3 space-y-2">
      <h3 className="text-xs font-semibold tracking-widest text-stone-500 uppercase">
        {ui(lang, "lookupResult")}
        {result.environment === "verification" && (
          <span className="ml-2 normal-case tracking-normal text-amber-700">
            {ui(lang, "lookupVerificationEnv")}
          </span>
        )}
      </h3>
      <p className={`text-sm font-medium ${good ? "text-emerald-800" : "text-red-800"}`}>
        {good ? "✓ " : "✕ "}
        {ui(lang, `lookup.${result.status}`, { date: result.asOf ?? ui(lang, "lookupToday") })}
      </p>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-xs">
        {rows
          .filter(([, v]) => v)
          .map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-stone-500">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
      </dl>
      <p className="text-[11px] leading-relaxed text-stone-400">
        {ui(lang, "lookupUpdated", { date: result.lastUpdateDate })} {result.attribution}
      </p>
    </div>
  );
}

function Requirements({ lang, findings }: { lang: Lang; findings: Finding[] }) {
  return (
    <div className="rounded-lg border border-stone-200 bg-white p-4">
      <h2 className="mb-3 text-xs font-semibold tracking-widest text-stone-500 uppercase">
        {ui(lang, "requirements")}
      </h2>
      <ul className="space-y-2">
        {findings.map((f) => (
          <li key={f.id} className="flex gap-2.5 text-sm">
            <span
              className={`mt-0.5 shrink-0 ${
                f.status === "ok"
                  ? "text-emerald-600"
                  : f.status === "warning"
                    ? "text-amber-600"
                    : "text-red-600"
              }`}
            >
              {f.status === "ok" ? "✓" : f.status === "warning" ? "!" : "✕"}
            </span>
            <span className="w-7 shrink-0 text-xs text-stone-400">{f.label}</span>
            <span className="min-w-0">
              <span className={f.status === "error" ? "text-red-900" : "text-stone-700"}>
                {t(lang, f.message, f.data)}
              </span>
              {f.evidence && (
                <span className="mt-0.5 block truncate font-mono text-xs text-stone-400">
                  {f.evidence}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
