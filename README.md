# 適格請求書チェッカー — Qualified Invoice Checker

**デモ / Live demo: https://tekikaku-seven.vercel.app**

日本の請求書が**インボイス制度**（2023年10月1日施行）の記載事項を満たしているかを確認するツールです。
登録番号のチェックデジット、和暦・西暦の日付、税率ごとの端数処理まで検証し、何が書かれていて何が足りないかを根拠付きで返します。

Checks a Japanese invoice against the **Invoice System** (インボイス制度, in force since
1 October 2023): the six mandatory particulars, the registration number's check digit,
和暦 dates and the per-rate consumption-tax rounding — and says what is missing, with the
evidence it read.

![The checker flagging tax rounded line by line](docs/screenshot.jpg)

*請求書の消費税額 ¥10,002 は、明細3行をそれぞれ切り上げた結果。税率ごとに1回の端数処理なら
¥9,999（切捨て）か ¥10,000（切上げ）になる。The invoice declares ¥10,002 of tax on ¥99,999
at 10%: rounding each line up gives that figure; rounding once per rate gives ¥9,999 or
¥10,000. The checker says so and shows both.*

```
npm install
npm run dev     # http://localhost:3000
npm test        # Vitest, 104 tests
npm run build
```

[日本語](#日本語) · [English](#english)

---

## 日本語

### 解決する課題

インボイス制度の下では、買手が仕入税額控除を受けるために、受け取った請求書が適格請求書の
記載事項を満たしている必要があります。経理担当者が目で確認している項目のうち、機械的に判定
できるものを自動化しました。

### 確認する内容

| | 記載事項 | 確認方法 |
|---|---|---|
| ① | 発行事業者の氏名又は名称 及び **登録番号** | 名称の抽出、`T`＋13桁の形式、**チェックデジット**（国税庁の計算式） |
| ② | 取引年月日 | 和暦（令和・平成・昭和、元年、R/H/S表記）と西暦。**存在しない和暦**（令和元年4月1日、平成31年5月1日など）は警告。2023年10月1日より前の日付も警告 |
| ③ | 取引内容・軽減税率の対象品目である旨 | 明細行の検出。8%の区分がある場合は「※」と凡例、または「軽減税率対象」の表示を確認 |
| ④ | 税率ごとに区分した対価の額 及び 適用税率 | 8%・10%ごとの税抜／税込金額 |
| ⑤ | 税率ごとの消費税額等 | 金額の有無と、**税率ごとに1回の端数処理**（切捨て・切上げ・四捨五入のいずれか）との整合 |
| ⑥ | 書類の交付を受ける事業者の氏名又は名称 | 「御中」「様」で終わる宛名 |

**適格簡易請求書**（小売・飲食・タクシー等）は別の書類種別として扱い、⑥は不要、
適用税率と消費税額等はどちらか一方で可としています。

PDF（テキスト層のあるもの）をドロップするか、テキストを貼り付けて使います。PDFから抽出した
テキストには「日」の代わりに康熙部首「⽇」（U+2F47）が入ることがあるため、NFKC正規化を
かけてから解析しています。

### 国税庁 適格請求書発行事業者公表システム Web-API

国税庁の仕様書（[第二編 リクエストの設定方法及び提供データの内容について](https://www.invoice-kohyo.nta.go.jp/files/k-web-api-kinou.pdf)）
に沿って実装しています。

- 取引年月日が読めた場合は **`/1/valid`（登録番号と日付を指定）** を使い、
  「**取引日時点で**登録されていたか」を判定します（登録前・失効・取消を区別）。
  日付がない場合は `/1/num`（最新の公表情報）。
- 応答はJSON（`type=21`）。仕様書に掲載されている応答例をそのままテストに使っています。
- アプリケーションIDはサーバー側のみで保持し、ブラウザには渡しません。
- **アプリケーションIDがなくても全機能がオフラインで動きます**（デモはID未設定）。
- 利用規約で求められている「国税庁によって保証されたものではない」旨の表示を、照会結果とともに出します。

**未検証の点：** 本物のアプリケーションIDでの照会はまだ行っていません。確認済みなのは、
本番ホスト（`web-api.invoice-kohyo.nta.go.jp`）と検証環境ホストが実在し、無効なIDに対して
仕様書どおり HTTP 404 を返すことまでです。

### テスト

Vitest で 104 件。チェックデジット（国税庁自身の法人番号 7000012050002 など）、和暦の境界（改元日）、端数処理、
5つのサンプル請求書、PDF抽出テキスト、Web-APIの応答解析（仕様書の応答例）、APIルートの
エンドツーエンド（通信部分はスタブ）を含みます。

---

## English

### The problem

Under the Invoice System, a buyer can only deduct the consumption tax on a purchase
(仕入税額控除) if the invoice carries six mandatory particulars. Accounting staff check
them by eye. This tool automates the part of that check that can be decided mechanically.

### What it checks

| | Particular | How |
|---|---|---|
| ① | Issuer's name and **registration number** | name extraction; `T` + 13 digits; the **check digit**, by the NTA's formula |
| ② | Transaction date | 和暦 (令和/平成/昭和, 元年, R/H/S) and 西暦. A **date outside its era** — 令和元年4月1日, 平成31年5月1日 — is flagged, as is a date before 2023-10-01 |
| ③ | What was sold, flagging reduced-rate items | item lines; with an 8% block, a ※ mark and its legend, or a 軽減税率対象 heading |
| ④ | Amounts split by tax rate, and the rate | 8% and 10% blocks, net or gross |
| ⑤ | Tax per rate | present, and consistent with **one rounding per rate** (down, up or half-up) |
| ⑥ | Recipient's name | the line ending in 御中 or 様 |

A **simplified invoice** (適格簡易請求書: retail, restaurants, taxis) is its own document
type: ⑥ is not required, and either the rate or the tax amount is enough.

#### The check digit

```
check = 9 − ( Σ(n=1..12) Pn × Qn ) mod 9
Pn = n-th digit from the RIGHT of the 12-digit base,  Qn = 1 if n is odd, 2 if even
```

Pinned by a real number: `7000012050002`, the National Tax Agency's own 法人番号 (as listed on
the 法人番号公表サイト), whose check digit is 7. Input is normalised
first: full-width digits, ideographic spaces, every kind of dash, and digits spaced out by
PDF extraction. A number of the wrong length is reported as such — not cut to 13 digits,
and not reported as missing.

#### The rounding rule

Rounding is done **once per tax rate on the whole invoice** (税率ごとに1回の端数処理).
Rounding each line and adding the results is not allowed, and it inflates the tax by a few
yen — the `端数処理の誤り` sample reproduces it. The direction of rounding is the business's
choice, so all three are accepted; only a figure matching none of them is flagged.

#### PDF in

`unpdf` reads the text layer server-side ([`app/api/read`](app/api/read/route.ts)); the file
is never written to disk. A scan has no text layer and is refused by name rather than parsed
as an empty document. [`docs/sample-invoice.pdf`](docs/sample-invoice.pdf) is a 請求書 to
try the demo with.

PDF generators often map CJK glyphs to the **Kangxi radical block**: extracting this
project's own sample gives `請求⽇` with U+2F47, not 日. `parseInvoice` normalises with
**NFKC**, which folds them back, and three tests fail if that call is removed.

### NTA register lookup (国税庁 Web-API)

Implemented against the NTA's specification
([第二編](https://www.invoice-kohyo.nta.go.jp/files/k-web-api-kinou.pdf), Ver.1.0 / 1.5版),
in [`lib/nta.ts`](lib/nta.ts) (pure: URLs, parsing, interpretation) and
[`app/api/nta/route.ts`](app/api/nta/route.ts) (the server-side proxy).

- When the invoice date is known, it calls **`/1/valid?number=…&day=…`**, which returns
  the record in force *on that day*. The question that matters for the deduction is
  whether the issuer was registered **when the transaction happened** — so the answer
  distinguishes registered / not yet registered / expired / revoked / not found.
  Without a date it calls `/1/num`.
- JSON responses (`type=21`) are parsed into typed records; the spec's own sample
  responses are the test fixtures.
- The application ID stays on the server.
- `NTA_API_ENV=verification` targets the NTA's 検証環境. Its sample numbers
  (e.g. `T8040001999011`) are fictitious and fail the check digit, so in that mode only the
  format is enforced.
- The notice required by the API's terms of use is shown with every result.

**Everything works offline without an application ID**, and the live demo runs without
one (`.env.example` lists the variables).

An earlier version of this route guessed the host as `api.invoice-kohyo.nta.go.jp`. Reading
the spec showed the real one is `web-api.invoice-kohyo.nta.go.jp` — the guessed name does
not even resolve.

**Not yet verified:** a lookup with a real application ID. What has been checked is that
the production and verification hosts exist and answer an invalid ID with HTTP 404, as the
spec's error table says. Two things the spec leaves open are handled defensively rather than
assumed: the response for a well-formed number that is not in the register, and the column
layout of the error CSV.

### How it is tested

104 Vitest tests:

- check digit against real numbers (the NTA's own 法人番号); normalisation; wrong-length numbers
- 和暦 parsing, including the 2019 era boundary and invalid days
- tax arithmetic in all three rounding directions, and per-line rounding detected
- the five sample invoices end to end, each asserting the outcome it advertises
- text exactly as PDF extraction produced it (Kangxi radicals)
- the Web-API layer on the spec's sample responses, and the API route end to end with the
  network stubbed (no ID → offline, `/valid` vs `/num`, error codes passed through)
- regression tests for each defect found in code review

### Layout

```
lib/number.ts     registration numbers: normalise, check digit, extraction
lib/era.ts        和暦 / 西暦 dates, era boundaries
lib/tax.ts        per-rate tax, the three rounding directions
lib/parse.ts      reads invoice text into a structured document (NFKC first)
lib/validate.ts   the six particulars + arithmetic, as a list of findings
lib/nta.ts        NTA Web-API: request URLs, response parsing, registration status
lib/pdf.ts        PDF in: text layer out, or a named reason
lib/i18n.ts       every message in Japanese and English
lib/samples.ts    five documents: three that pass, two that fail on purpose
app/page.tsx      the UI
app/api/read/     PDF upload, read in memory and discarded
app/api/nta/      server-side proxy to the NTA register
```

The validator never returns a bare boolean: it returns findings, each with a status, a
message key and the evidence read from the document. The UI renders them; the tests
assert on them.

### Known limits

- **The parser is heuristic.** There is no standard layout for a 請求書. It reads the shapes
  that occur in the samples and in the PDF tested, and reports what it could not find
  instead of guessing — but it has not been run on a large set of real invoices.
- **Text layer in, not scans.** A photographed invoice needs OCR first.
- **Only 8% and 10%**, the rates in force.
- **Form, not substance.** Whether a purchase is deductible is a question for an accountant.
- **The sample registration numbers were chosen for their valid check digit only.** They
  were not looked up in the register.

### Why this exists

I work in application support on accounting software for French local government, and I am
moving to Japan. The Invoice System is the closest thing in Japanese accounting to the
French invoicing rules I troubleshoot every day — same idea, different arithmetic, and a
check digit France does not have. Building the validator was how I learned the difference.
