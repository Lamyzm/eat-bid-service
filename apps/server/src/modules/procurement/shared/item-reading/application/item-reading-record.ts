/** @module 책임: 공고 글에서 읽어 낸 품목(ADR 0138)의 application record를 소유한다 — 목록·공고 하나·분석 이력이 같은 꼴을 싣는다. */
import type { AuctionItemAtom, ItemReading } from "@eatbid/contracts";

type ReadItems = Extract<ItemReading, { readonly state: "read" }>;

/** 읽어 낸 품목 하나다. `word`는 원문에서 품목으로 읽은 글자 그대로다. */
export interface ItemReadingItemRecord {
  readonly item: AuctionItemAtom;
  readonly certainty: ReadItems["items"][number]["certainty"];
  readonly word: string;
}

/**
 * 공고 하나의 읽기다. `read`의 품목은 어휘 순서이고 비어 있지 않다. 품목이 없는 까닭은 둘로 나눈다 — `none`은 글을 읽었지만 더한 품목이 없는 것이고,
 * `not-read`는 그 줄이 실린 build가 글을 읽지 않았거나 줄이 아예 없는 것이다. 하나로 합치면 새 build 전의 모든 공고가 품목 미상으로 보인다.
 */
export type ItemReadingRecord =
  | { readonly state: "read"; readonly source: ReadItems["source"]; readonly wordsVersion: string; readonly items: readonly ItemReadingItemRecord[] }
  | { readonly state: "none"; readonly wordsVersion: string }
  | { readonly state: "not-read" };
