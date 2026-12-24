/**
 * @module 책임: eaT 품목 칸이 비었거나 옛 낱말인 공고에서 낱말 표로 읽어 낸 품목의 wire 꼴(읽음 상태·출처·표 버전·품목마다 확실성과 낱말)과, 그 품목으로
 * 센 응답이 싣는 build 계보의 꼴을 소유한다(ADR 0138).
 */
import { z } from "zod";

import { AUCTION_ITEM_ATOMS, auctionItemAtomSchema } from "./auction-item";
import { martBuildLineageSchema } from "./mart-lineage";

/**
 * 품목을 읽은 칸이다. `item-field`는 eaT 품목 칸에 남은 옛 낱말(`축산물`), `title`은 공고 제목이다. 한 공고의 품목은 한 칸에서만 온다.
 */
export const ITEM_READING_SOURCES = ["item-field", "title"] as const;

/** `named`는 글이 그 품목을 말한 것이고, `possible`은 묶음 이름이라 섞였을 수 있는 것이다(`축산물`이라고만 적은 공고의 가금류). */
export const ITEM_READING_CERTAINTIES = ["named", "possible"] as const;

/** 공고 글을 읽은 낱말 표의 버전이다. */
const itemWordsVersionSchema = z.string().min(1).max(32);

/**
 * 우리가 공고 글에서 읽은 품목이다. **eaT가 준 품목이 아니다** — 화면은 eaT 품목(`itemLabel`)과 구분해 보이고, 이 품목이 있어도 그 공고는 eaT가
 * 품목으로 참가를 제한하지 않은 공고다(ADR 0138 결정 9). `word`는 그 칸에서 품목으로 읽은 글자 그대로다.
 *
 * 품목이 없는 상태는 둘이다. `none`은 이 공고를 보았지만 더한 품목이 없는 것이다 — eaT 품목 칸이 이미 다 말했거나, 비었는데 글도 품목을 말하지 않았다.
 * `not-read`는 이 공고가 실린 자료가 글을 읽기 전에 만들어졌거나 공고가 아직 어느 자료에도 없는 것이다. 화면이 `not-read`를 품목 미상이라고 말하면
 * 틀린 말이 된다.
 */
export const itemReadingSchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("read"),
    source: z.enum(ITEM_READING_SOURCES),
    wordsVersion: itemWordsVersionSchema,
    items: z.array(z.strictObject({
      item: auctionItemAtomSchema,
      certainty: z.enum(ITEM_READING_CERTAINTIES),
      word: z.string().min(1).max(512),
    })).min(1).max(AUCTION_ITEM_ATOMS.length),
  }),
  z.strictObject({ state: z.literal("none"), wordsVersion: itemWordsVersionSchema }),
  z.strictObject({ state: z.literal("not-read") }),
]).meta({ id: "ItemReading" });

/**
 * 읽어 낸 품목으로 거르고 셀 수 있는 조회의 build 계보다. `itemWordsVersion`은 `include=item-reading`으로 물은 응답에만 있고, 활성 build가 없으면 이 칸도
 * 없다. null이면 그 build는 공고 글을 읽지 않았다 — 품목 건수와 `품목 미상` 수가 eaT 품목만으로 센 수라는 뜻이다. 건수만 주는 응답은 이 칸으로만
 * 두 경우를 나눌 수 있다.
 */
export const itemReadBuildLineageSchema = martBuildLineageSchema.safeExtend({
  itemWordsVersion: itemWordsVersionSchema.nullable().optional(),
});

export type ItemReading = z.infer<typeof itemReadingSchema>;
export type ItemReadBuildLineage = z.infer<typeof itemReadBuildLineageSchema>;
