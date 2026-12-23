/** @module 책임: 공고 글에서 읽어 낸 품목(ADR 0138)의 application record를 소유한다 — 목록·공고 하나·분석 이력이 같은 꼴을 싣는다. */
import type { AuctionItemAtom, ItemReading } from "@eatbid/contracts";

/** 읽어 낸 품목 하나다. `word`는 원문에서 품목으로 읽은 글자 그대로다. */
export interface ItemReadingItemRecord {
  readonly item: AuctionItemAtom;
  readonly certainty: ItemReading["items"][number]["certainty"];
  readonly word: string;
}

/** 공고 하나의 읽기다. 품목은 어휘 순서이고 비어 있지 않다 — 읽어 낸 것이 없는 공고는 record 자체가 null이다. */
export interface ItemReadingRecord {
  readonly source: ItemReading["source"];
  readonly wordsVersion: string;
  readonly items: readonly ItemReadingItemRecord[];
}
