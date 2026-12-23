/** @module 책임: 읽어 낸 품목 record를 공개 wire 꼴로 옮기는 한 규칙을 소유한다 — 목록·공고 하나·분석 이력 presenter가 함께 쓴다(ADR 0135). */
import type { ItemReading } from "@eatbid/contracts";

import type { ItemReadingRecord } from "../../application/item-reading-record";

/** 칸을 이름으로 적는다. record에 칸이 늘어도 strict wire로 새지 않게 하려는 것이다. 읽어 낸 것이 없으면 null 그대로다. */
export function itemReadingWire(record: ItemReadingRecord | null): ItemReading | null {
  if (record === null) return null;
  return {
    source: record.source,
    wordsVersion: record.wordsVersion,
    items: record.items.map(({ item, certainty, word }) => ({ item, certainty, word })),
  };
}
