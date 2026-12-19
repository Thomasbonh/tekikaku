export type Lang = "ja" | "en";

type Dict = Record<string, string>;

/** {name} placeholders are filled from a finding's `data`. */
export const MESSAGES: Record<Lang, Dict> = {
  ja: {
    "issuer.found": "発行事業者の氏名又は名称を確認しました。",
    "issuer.missing": "発行事業者の氏名又は名称が見当たりません。",

    "registration.valid": "登録番号は形式・チェックデジットともに正しい形です。",
    "registration.missing": "登録番号（T＋13桁）が記載されていません。",
    "registration.checkDigit":
      "チェックデジットが一致しません。先頭は {expected} のはずです（誤記の可能性）。",
    "registration.no-t-prefix": "登録番号が「T」で始まっていません。",
    "registration.wrong-length": "登録番号はTに続く13桁である必要があります。",
    "registration.non-numeric": "登録番号に数字以外の文字が含まれています。",

    "date.found": "取引年月日：{iso}",
    "date.missing": "取引年月日が読み取れません。",
    "date.beforeSystem": "日付（{iso}）がインボイス制度開始日（2023年10月1日）より前です。",
    "date.eraOutOfRange":
      "「{source}」は存在しない和暦です（{era}の期間外）。改元時に更新されていない発行システムでよく見られます。",

    "items.found": "取引内容を {count} 行検出しました。",
    "items.missing": "取引内容が読み取れません。",

    "reduced.marked": "軽減税率の対象品目である旨が明示されています。",
    "reduced.unmarked":
      "8%対象がありますが、軽減税率対象品目である旨（※など）の記載が見当たりません。",

    "blocks.found": "税率ごとに区分された対価の額を確認しました（{rates}）。",
    "blocks.missing": "税率ごとに区分した対価の額が見当たりません。",
    "blocks.incomplete": "{rates} の対価の額が読み取れません。",

    "tax.found": "税率ごとの消費税額等を確認しました。",
    "tax.missing": "消費税額等が見当たりません。",
    "tax.missingForRate": "{rates} の消費税額等が記載されていません。",
    "tax.simplifiedOk":
      "簡易請求書のため、適用税率の記載があれば消費税額等は省略できます（{rates}）。",

    "recipient.found": "交付を受ける事業者の氏名又は名称を確認しました。",
    "recipient.missing": "宛名（交付を受ける事業者の氏名又は名称）がありません。",
    "recipient.notRequired": "適格簡易請求書のため、宛名の記載は不要です。",

    "calc.consistent": "{rate}：消費税額 {declared} 円は対価の額と整合しています。",
    "calc.mismatch":
      "{rate}：消費税額 {declared} 円は計算と {gap} 円ずれています（切捨て {expected} / 切上げ {expectedCeil}）。明細ごとに端数処理していませんか。",
    "calc.totalMismatch": "合計 {printed} 円と内訳の合計 {computed} 円が {gap} 円ずれています。",
  },
  en: {
    "issuer.found": "Issuer name found.",
    "issuer.missing": "The issuer's name is missing.",

    "registration.valid": "Registration number is well-formed and the check digit matches.",
    "registration.missing": "No registration number (T + 13 digits) on the document.",
    "registration.checkDigit":
      "Check digit does not match — the first digit should be {expected}. Likely a typo.",
    "registration.no-t-prefix": "The registration number does not start with “T”.",
    "registration.wrong-length": "A registration number is T followed by exactly 13 digits.",
    "registration.non-numeric": "The registration number contains non-numeric characters.",

    "date.found": "Transaction date: {iso}",
    "date.missing": "No transaction date could be read.",
    "date.eraOutOfRange":
      "\"{source}\" is not a real date: it falls outside the {era} era. Typical of invoicing software not updated for the 2019 era change.",
    "date.beforeSystem":
      "The date ({iso}) is before the Invoice System came into force on 1 Oct 2023.",

    "items.found": "Found {count} line(s) of transaction detail.",
    "items.missing": "No transaction detail could be read.",

    "reduced.marked": "Reduced-rate items are flagged, as required.",
    "reduced.unmarked":
      "There are 8% lines, but nothing marks which items are reduced-rate (usually ※).",

    "blocks.found": "Amounts are split by tax rate ({rates}).",
    "blocks.missing": "Amounts are not split by tax rate.",
    "blocks.incomplete": "No base amount could be read for {rates}.",

    "tax.found": "Tax amount stated for each rate.",
    "tax.missing": "No tax amount on the document.",
    "tax.missingForRate": "No tax amount stated for {rates}.",
    "tax.simplifiedOk":
      "Simplified invoice: stating the applicable rate is enough, tax amount may be omitted ({rates}).",

    "recipient.found": "Recipient name found.",
    "recipient.missing": "The recipient's name is missing.",
    "recipient.notRequired": "A simplified invoice does not need a recipient name.",

    "calc.consistent": "{rate}: tax of ¥{declared} agrees with the base amount.",
    "calc.mismatch":
      "{rate}: tax of ¥{declared} is off by ¥{gap} (floor ¥{expected} / ceil ¥{expectedCeil}). Rounding was probably done line by line.",
    "calc.totalMismatch": "Printed total ¥{printed} differs from the sum of the blocks ¥{computed} by ¥{gap}.",
  },
};

export const UI: Record<Lang, Dict> = {
  ja: {
    title: "適格請求書チェッカー",
    subtitle: "インボイス制度の記載事項と消費税額の整合性を確認します。",
    paste: "請求書のテキストを貼り付けてください",
    samples: "サンプル",
    kind: "書類の種類",
    standard: "適格請求書",
    simplified: "適格簡易請求書",
    check: "チェックする",
    clear: "クリア",
    compliant: "記載事項を満たしています",
    notCompliant: "記載事項に不備があります",
    errorCount: "{n} 件の不備",
    warningCount: "{n} 件の注意",
    extracted: "読み取り結果",
    issuer: "発行事業者",
    recipient: "宛名",
    number: "登録番号",
    date: "取引年月日",
    total: "合計",
    rateTable: "税率ごとの内訳",
    rate: "税率",
    net: "対価の額(税抜)",
    gross: "対価の額(税込)",
    tax: "消費税額等",
    none: "—",
    lookup: "国税庁で照会",
    lookupOff: "国税庁Web-APIのアプリケーションIDが未設定のため、オフラインで検証しています。",
    lookupBusy: "照会中…",
    requirements: "記載事項",
    emptyState: "左のサンプルを選ぶか、請求書のテキストを貼り付けてください。",
    dropPdf: "PDFをドロップ、またはクリックして選択",
    dropHint: "テキスト層のあるPDFのみ、4MBまで。サーバー上で一度読み取り、保存しません。",
    dropBusy: "読み取り中…",
    readFrom: "{name}（{pages}ページ）から読み取りました",
    or: "または",
    "read.not-a-pdf": "PDFファイルではありません。",
    "read.empty-document": "ファイルが空です。",
    "read.too-large": "ファイルが大きすぎます（4MBまで）。",
    "read.no-text-layer":
      "テキスト層がありません。スキャンした紙の請求書と思われます。OCRを通すか、テキストを貼り付けてください。",
    "read.unreadable": "PDFを読み取れませんでした。",
    lookupResult: "国税庁 公表システムの照会結果",
    lookupFailed: "照会できませんでした",
    lookupVerificationEnv: "検証環境（架空のサンプルデータ）",
    lookupToday: "現時点",
    "lookup.registered": "{date} 時点で適格請求書発行事業者として登録されています。",
    "lookup.not-yet-registered": "{date} 時点ではまだ登録されていません（登録日より前の取引）。",
    "lookup.expired": "{date} 時点で登録が失効しています。",
    "lookup.revoked": "{date} 時点で登録が取り消されています。",
    "lookup.not-found": "公表システムにこの登録番号の公表情報がありません。",
    lookupName: "公表されている名称",
    lookupOnInvoice: "請求書上の名称",
    lookupRegistered: "登録年月日",
    lookupExpired: "失効年月日",
    lookupRevoked: "取消年月日",
    lookupUpdated: "公表情報の最終更新日 {date}。",
    legalNote:
      "本ツールは記載事項の形式確認を行うものであり、税務上の判断を保証するものではありません。",
  },
  en: {
    title: "Qualified Invoice Checker",
    subtitle:
      "Checks a Japanese invoice against the Invoice System's mandatory particulars and its tax arithmetic.",
    paste: "Paste the text of an invoice",
    samples: "Samples",
    kind: "Document type",
    standard: "Qualified invoice",
    simplified: "Simplified invoice",
    check: "Check",
    clear: "Clear",
    compliant: "All mandatory particulars present",
    notCompliant: "Mandatory particulars are missing",
    errorCount: "{n} problem(s)",
    warningCount: "{n} warning(s)",
    extracted: "What was read",
    issuer: "Issuer",
    recipient: "Recipient",
    number: "Registration no.",
    date: "Date",
    total: "Total",
    rateTable: "Breakdown by tax rate",
    rate: "Rate",
    net: "Base (excl. tax)",
    gross: "Base (incl. tax)",
    tax: "Tax",
    none: "—",
    lookup: "Look up at the NTA",
    lookupOff:
      "No NTA Web-API application ID configured — validation runs fully offline.",
    lookupBusy: "Looking up…",
    requirements: "Mandatory particulars",
    emptyState: "Pick a sample on the left, or paste the text of an invoice.",
    dropPdf: "Drop a PDF invoice here, or click to choose one",
    dropHint: "PDF with a text layer, up to 4 MB. Read once on the server, never stored.",
    dropBusy: "Reading…",
    readFrom: "Read from {name} ({pages} page(s))",
    or: "or",
    "read.not-a-pdf": "That is not a PDF.",
    "read.empty-document": "The file is empty.",
    "read.too-large": "The file is too large (4 MB maximum).",
    "read.no-text-layer":
      "No text layer — this looks like a scan of a paper invoice. Run it through OCR, or paste the text instead.",
    "read.unreadable": "The PDF could not be read.",
    lookupResult: "NTA register lookup",
    lookupFailed: "The lookup failed",
    lookupVerificationEnv: "verification environment (fictitious sample data)",
    lookupToday: "today",
    "lookup.registered": "Registered as a qualified invoice issuer on {date}.",
    "lookup.not-yet-registered": "Not yet registered on {date} — the transaction predates the registration.",
    "lookup.expired": "Registration had expired by {date}.",
    "lookup.revoked": "Registration had been revoked by {date}.",
    "lookup.not-found": "The register publishes no record for this number.",
    lookupName: "Published name",
    lookupOnInvoice: "Name on the invoice",
    lookupRegistered: "Registered on",
    lookupExpired: "Expired on",
    lookupRevoked: "Revoked on",
    lookupUpdated: "Register last updated {date}.",
    legalNote:
      "This tool checks the form of a document. It is not tax advice and guarantees nothing about your filing.",
  },
};

export function fill(template: string, data?: Record<string, string | number>): string {
  if (!data) return template;
  return template.replace(/\{(\w+)\}/g, (whole, key: string) =>
    key in data ? String(data[key]) : whole,
  );
}

export function t(lang: Lang, key: string, data?: Record<string, string | number>): string {
  return fill(MESSAGES[lang][key] ?? UI[lang][key] ?? key, data);
}

export function ui(lang: Lang, key: string, data?: Record<string, string | number>): string {
  return fill(UI[lang][key] ?? key, data);
}
