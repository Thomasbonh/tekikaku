import type { InvoiceKind } from "./types";

/**
 * Sample documents, written the way French- and Japanese-made accounting
 * packages actually print them.
 *
 * The registration numbers below are checksum-valid examples built for this
 * demo — they are not real registrations and are not looked up anywhere
 * unless you plug in an NTA application ID.
 */

export interface Sample {
  id: string;
  title: { ja: string; en: string };
  note: { ja: string; en: string };
  kind: InvoiceKind;
  /** Expected outcome, so the demo can say "this one is meant to fail". */
  expected: "pass" | "fail";
  text: string;
}

export const SAMPLES: Sample[] = [
  {
    id: "standard-ok",
    title: { ja: "適格請求書（標準税率のみ）", en: "Qualified invoice — 10% only" },
    note: {
      ja: "記載事項①〜⑥がすべて揃った請求書。",
      en: "All six mandatory particulars present.",
    },
    kind: "standard",
    expected: "pass",
    text: `請求書

株式会社みどり商事　御中

発行日：令和7年3月31日

株式会社シズカ工房
登録番号：T5010001008697
東京都渋谷区神宮前1-2-3

ご請求金額　￥110,000

【明細】
ウェブサイト デザイン制作費　1式　100,000円

10%対象　100,000円　消費税　10,000円
合計　110,000円`,
  },
  {
    id: "mixed-ok",
    title: { ja: "適格請求書（軽減税率あり）", en: "Qualified invoice — mixed 8% / 10%" },
    note: {
      ja: "8%と10%が混在し、※で軽減税率対象を明示している。",
      en: "Reduced-rate items flagged with ※ and explained in a legend.",
    },
    kind: "standard",
    expected: "pass",
    text: `請求書

有限会社たなか食品　御中

取引年月日：2025年10月15日

合同会社さくら物産
登録番号 T4030002015551

【明細】
※ 煎茶ギフトセット　　10個　12,000円
　 ギフト包装資材　　　10個　 8,000円

8%対象　12,000円　消費税　960円
10%対象　8,000円　消費税　800円
合計　21,760円

※印は軽減税率対象品目です。`,
  },
  {
    id: "bad-number",
    title: { ja: "登録番号の誤り", en: "Wrong registration number" },
    note: {
      ja: "登録番号のチェックデジットが不一致。宛名も欠落。",
      en: "Check digit does not match, and the recipient is missing.",
    },
    kind: "standard",
    expected: "fail",
    text: `請求書

発行日：令和7年2月14日

株式会社シズカ工房
登録番号：T6010001008697

【明細】
コンサルティング費用　200,000円

10%対象　200,000円　消費税　20,000円
合計　220,000円`,
  },
  {
    id: "rounding",
    title: { ja: "端数処理の誤り", en: "Rounding done per line" },
    note: {
      ja: "明細ごとに端数処理した結果、消費税額が2円多い。税率ごとに1回が原則。",
      en: "Tax rounded line by line instead of once per rate — ¥2 too much.",
    },
    kind: "standard",
    expected: "fail",
    text: `請求書

株式会社あおぞら　御中
請求日：令和7年11月30日

株式会社シズカ工房
登録番号：T5010001008697

【明細】
ウェブ保守 9月分　33,333円
ウェブ保守 10月分　33,333円
ウェブ保守 11月分　33,333円

10%対象　99,999円　消費税　10,002円
合計　110,001円`,
  },
  {
    id: "simplified",
    title: { ja: "適格簡易請求書（レシート）", en: "Simplified invoice — receipt" },
    note: {
      ja: "小売・飲食業等。宛名は不要、適用税率か消費税額のどちらかでよい。",
      en: "Retail and restaurants: no recipient needed, rate or tax amount is enough.",
    },
    kind: "simplified",
    expected: "pass",
    text: `領収書

2025年12月1日

カフェ・シズカ
登録番号 T2110001012345

ブレンドコーヒー　500円
サンドイッチ　　　650円

合計　1,150円
10%対象　税込1,150円`,
  },
];

export function sampleById(id: string): Sample | undefined {
  return SAMPLES.find((s) => s.id === id);
}
