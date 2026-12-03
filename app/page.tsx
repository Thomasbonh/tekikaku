"use client";

import { useMemo, useState } from "react";
import { type Lang, t, ui } from "@/lib/i18n";
import { parseInvoice } from "@/lib/parse";
import { SAMPLES } from "@/lib/samples";
import { formatYen } from "@/lib/tax";
import type { Finding, InvoiceKind, ParsedInvoice, ValidationResult } from "@/lib/types";
import { validateInvoice } from "@/lib/validate";

interface LookupState {
  status: "idle" | "busy" | "done" | "off" | "error";
  message?: string;
}

export default function Page() {
  const [lang, setLang] = useState<Lang>("ja");
  const [text, setText] = useState("");
  const [kind, setKind] = useState<InvoiceKind>("standard");
  const [activeSample, setActiveSample] = useState<string | null>(null);
  const [lookup, setLookup] = useState<LookupState>({ status: "idle" });

  const parsed = useMemo(() => (text.trim() ? parseInvoice(text) : null), [text]);
  const result = useMemo(() => (parsed ? validateInvoice(parsed, kind) : null), [parsed, kind]);

  function loadSample(id: string) {
    const sample = SAMPLES.find((s) => s.id === id);
    if (!sample) return;
    setText(sample.text);
    setKind(sample.kind);
    setActiveSample(id);
    setLookup({ status: "idle" });
  }

  async function runLookup() {
    if (!parsed?.registrationNumber) return;
    setLookup({ status: "busy" });
    try {
      const res = await fetch(`/api/nta?number=${encodeURIComponent(parsed.registrationNumber)}`);
      const body = await res.json();
      if (res.status === 503) {
        setLookup({ status: "off", message: ui(lang, "lookupOff") });
      } else if (!res.ok) {
        setLookup({ status: "error", message: String(body.error ?? "error") });
      } else {
        setLookup({
          status: "done",
          message: JSON.stringify(body.data ?? body.raw ?? body).slice(0, 400),
        });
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
                  }}
                  className="text-xs text-stone-500 underline-offset-2 hover:underline"
                >
                  {ui(lang, "clear")}
                </button>
              )}
            </div>
            <textarea
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setActiveSample(null);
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
            <p className="mt-2 text-xs break-all text-stone-500">{lookup.message}</p>
          )}
        </div>
      )}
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
