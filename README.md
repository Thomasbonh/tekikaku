# 適格請求書チェッカー — Qualified Invoice Checker

Checks a Japanese invoice against the **Invoice System** (インボイス制度, in force since
1 October 2023): the six mandatory particulars, the registration number's check digit,
and the consumption-tax arithmetic.

Paste the text of a 請求書, get back what the document actually says and what is missing
from it. Every check runs offline — no API key required.

**Live: https://tekikaku-seven.vercel.app**

![The checker flagging tax rounded line by line](docs/screenshot.jpg)

*Above: the invoice declares ¥10,002 of tax on ¥99,999 at 10%. Rounding each of the three
lines up gives that figure; rounding once per rate, as the Invoice System requires, gives
¥9,999 or ¥10,000. The checker says so and shows both.*

```
npm install
npm run dev     # http://localhost:3000
npm test        # 48 tests
```

---

## What it checks

### 記載事項 — the six mandatory particulars

A document only lets the buyer claim input tax credit (仕入税額控除) if it carries all six:

| | Particular | |
|---|---|---|
| ① | 適格請求書発行事業者の氏名又は名称 及び 登録番号 | issuer's name and registration number |
| ② | 取引年月日 | transaction date |
| ③ | 取引内容（軽減税率の対象品目である旨） | what was sold, flagging reduced-rate items |
| ④ | 税率ごとに区分して合計した対価の額 及び 適用税率 | amounts split by tax rate |
| ⑤ | 税率ごとに区分した消費税額等 | tax amount per rate |
| ⑥ | 書類の交付を受ける事業者の氏名又は名称 | recipient's name |

適格簡易請求書 (retail, restaurants, taxis, parking) is handled as its own document type:
⑥ is not required, and ④/⑤ need only one of the two.

### 登録番号 — the check digit

A registration number is `T` + 13 digits. The first of those 13 is a check digit over the
other 12, by the National Tax Agency's formula:

```
check = 9 − ( Σ(n=1..12) Pn × Qn ) mod 9

Pn = the n-th digit from the RIGHT of the 12-digit base
Qn = 1 when n is odd, 2 when n is even
```

This catches transcription errors without contacting anything. Implemented in
[`lib/number.ts`](lib/number.ts) and pinned by the NTA's own published examples:

```
7000012050002     base 000012050002, odd sum 9, even sum 1
                  9 + 1×2 = 11,  11 mod 9 = 2,  9 − 2 = 7   ✓
base 012401043351 Σ = 34,  34 mod 9 = 7,  9 − 7 = 2         ✓
```

Input is normalised first: full-width digits (`Ｔ７０…`), ideographic spaces, and every
flavour of dash people type into an invoice field.

### 消費税額 — the rounding rule

Under the Invoice System, rounding is done **once per tax rate on the whole invoice**
(税率ごとに1回の端数処理). Rounding each line and adding the results is not allowed, and
it silently inflates the total by a few yen.

That is the most common arithmetic defect on a real invoice, and the `端数処理の誤り`
sample reproduces it: three lines of ¥33,333, each rounded up to ¥3,334, giving ¥10,002
where ¥99,999 × 10% should yield ¥9,999 or ¥10,000.

The direction of rounding (切捨て / 切上げ / 四捨五入) is the business's own choice, so all
three are accepted — only a figure matching none of them is flagged.

### Dates

和暦 and 西暦 both appear on invoices, often on the same page. `令和7年3月31日`,
`令和元年`, `R7年10月1日`, `平成31年4月30日`, `2025/10/15` and full-width variants all
resolve to an ISO date, and a date before 2023-10-01 raises a warning.

---

## 国税庁 Web-API (optional)

The NTA publishes a lookup API for the register of qualified invoice issuers. It is free,
but the application ID goes through provisional registration, main registration and a
review by the 軽減税率・インボイス制度対応室 — reckon on a week to a month.

Without an ID the app says so and keeps working: format and check-digit verification need
no network at all.

```bash
cp .env.example .env.local   # then fill in NTA_APP_ID
```

The exact request shape is specified only in a PDF
([第二編](https://www.invoice-kohyo.nta.go.jp/files/k-web-api-kinou.pdf), 4.4 MB), so every
part of it is an environment variable in [`app/api/nta/route.ts`](app/api/nta/route.ts)
rather than a hard-coded guess — the first real response is how you confirm what the PDF
meant.

The NTA's terms require any public service built on this data to display a notice stating
that the Agency does not guarantee it; the string is in the route and is returned with
every lookup.

---

## Layout

```
lib/number.ts     registration numbers: normalise, check digit, extraction
lib/era.ts        和暦 / 西暦 dates
lib/tax.ts        per-rate tax, the three rounding directions
lib/parse.ts      reads invoice text into a structured document
lib/validate.ts   the six particulars + arithmetic, as a list of findings
lib/i18n.ts       every message in Japanese and English
lib/samples.ts    five documents: three that pass, two that fail on purpose
app/page.tsx      the UI — live, no submit button
app/api/nta/      server-side proxy to the NTA register
```

The validator never throws and never returns a bare boolean: it returns findings, each
with a status, a message and the evidence it found in the document. The UI renders them;
the tests assert on them.

---

## Known limits

- **Text in, not PDF in.** Pulling the text out of a PDF (`unpdf`) is the next step; the
  parser already takes whatever text it is given.
- **The parser is heuristic.** There is no standard layout for a 請求書 — every accounting
  package prints its own. It reads the shapes that actually occur and reports what it could
  not find instead of guessing. The five samples pin the behaviour.
- **Only 8% and 10%.** The rates in force. Historical 5% and 3% invoices are out of scope.
- **Form, not substance.** Whether an issuer is genuinely registered is a question for the
  NTA register; whether a purchase is deductible is a question for an accountant.
- **The sample registration numbers are checksum-valid examples built for this demo.** They
  are not real registrations.

---

## Why this exists

I work in application support on accounting software for French local government, and I am
moving to Japan. The Invoice System is the closest thing in Japanese accounting to the
French invoicing rules I troubleshoot every day — same idea, different arithmetic, and a
check digit France does not have. Building the validator was how I learned the difference.
