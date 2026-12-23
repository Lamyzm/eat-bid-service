/** @module 책임: eaT 품목 칸이 비었거나 옛 낱말인 공고에서 낱말 표로 읽어 낸 품목의 wire 꼴(출처·표 버전·품목마다 확실성과 낱말)을 소유한다(ADR 0138). */
import { z } from "zod";

import { AUCTION_ITEM_ATOMS, auctionItemAtomSchema } from "./auction-item";

/**
 * 품목을 읽은 칸이다. `item-field`는 eaT 품목 칸에 남은 옛 낱말(`축산물`), `title`은 공고 제목이다. 한 공고의 품목은 한 칸에서만 온다.
 */
export const ITEM_READING_SOURCES = ["item-field", "title"] as const;

/** `named`는 글이 그 품목을 말한 것이고, `possible`은 묶음 이름이라 섞였을 수 있는 것이다(`축산물`이라고만 적은 공고의 가금류). */
export const ITEM_READING_CERTAINTIES = ["named", "possible"] as const;

/**
 * 우리가 공고 글에서 읽은 품목이다. **eaT가 준 품목이 아니다** — 화면은 eaT 품목(`itemLabel`)과 구분해 보이고, 이 품목이 있어도 그 공고는 eaT가
 * 품목으로 참가를 제한하지 않은 공고다(ADR 0138 결정 9). `word`는 그 칸에서 품목으로 읽은 글자 그대로다.
 */
export const itemReadingSchema = z.strictObject({
  source: z.enum(ITEM_READING_SOURCES),
  wordsVersion: z.string().min(1).max(32),
  items: z.array(z.strictObject({
    item: auctionItemAtomSchema,
    certainty: z.enum(ITEM_READING_CERTAINTIES),
    word: z.string().min(1).max(512),
  })).min(1).max(AUCTION_ITEM_ATOMS.length),
}).meta({ id: "ItemReading" });

export type ItemReading = z.infer<typeof itemReadingSchema>;
