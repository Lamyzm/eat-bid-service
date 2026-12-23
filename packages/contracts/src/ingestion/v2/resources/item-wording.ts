/** @module 책임: 품목 칸 밖에서 품목을 적은 원천 글자를 해석 없이 싣는 v2 가산 블록의 계약을 소유한다. */
import { z } from "zod";

/** 한 칸에 적힌 글자의 상한이다. 품목 칸(`classification.sourceCategoryLabel`)과 같은 값이다. */
const itemWordingLabelSchema = z.string().min(1).max(512);

/**
 * 품목 칸(`ds_info.MAIN_ITEMS`)이 비어 있어도 기관은 품목 내역(`ds_itemList.MLFD_CLASS_NM`)과 공동구매 학교 줄
 * (`ds_schList.ITEM_GB_NM`)에 품목을 적는다. 여기에는 그 글자만 원문 그대로 싣는다. 어느 품목인지 읽는 일은 낱말 표를
 * 가진 mart build의 해석이라 이 계약에 섞지 않는다(ADR 0135 결정 1·7, AGENTS 3).
 *
 * root의 `itemWording`이 optional인 이유는 `location.eligibilityAreas`와 같다. 키가 없으면 "이 칸을 보지 않은 parser
 * version"이고 빈 배열은 "보았으나 적힌 글자가 없는 공고"다. 두 사실을 null 하나로 접지 않는다(ADR 0038).
 */
export const normalizedItemWordingSchema = z.strictObject({
  purchaseLineLabels: z.array(itemWordingLabelSchema).max(512),
  groupPurchaseItemLabels: z.array(itemWordingLabelSchema).max(512),
}).meta({
  id: "NormalizedItemWording",
  description:
    "Distinct source texts, in source order, that name the purchased items outside the item field: purchase lines and group-purchase school rows. No item is inferred here.",
});

export type NormalizedItemWording = z.infer<typeof normalizedItemWordingSchema>;
