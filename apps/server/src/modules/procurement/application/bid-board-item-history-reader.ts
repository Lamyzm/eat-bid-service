/**
 * @module 책임: 넣을 공고의 `전국 값` 까닭 가운데 "이 품목 첫 공고"를 가르는 재료(업체마다 지난 투찰의 품목 원자, 열린 공고마다 품목 원자)를
 * 읽는 port와 그 판정을 정의한다(#505).
 */
import type { Temporal } from "@eatbid/domain";

export interface BidBoardItemHistoryQuery {
  readonly supplierPartyIds: readonly bigint[];
  readonly auctionAttemptIds: readonly bigint[];
  /** 지난 투찰을 세는 개찰 시각 창이다. 양끝은 use case가 주입된 clock으로 정한다(AGENTS 17). */
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
}

export interface BidBoardItemHistory {
  /** 활성 열린 공고 build에서 공고마다 품목 원자 code value id다. 원자가 없는 공고(라벨 미관측·어휘 밖)는 map에 없다. */
  readonly auctionItems: ReadonlyMap<bigint, ReadonlySet<bigint>>;
  /** 업체마다 창 안 투찰한 공고의 품목 원자다. 품목을 관측한 투찰이 하나도 없는 업체는 map에 없다. */
  readonly supplierItems: ReadonlyMap<bigint, ReadonlySet<bigint>>;
}

export interface BidBoardItemHistoryReader {
  read(query: BidBoardItemHistoryQuery): Promise<BidBoardItemHistory>;
}

/**
 * 이 업체가 이 공고의 품목을 처음 넣는지다. 모르면 null이다 — 업체의 지난 투찰에 품목을 관측한 공고가 없거나(품목 코드 빈 달 2025-10~2026-08,
 * 메모 "품목 코드 빈틈") 이 공고의 품목을 모르면 첫 품목이라 단정하지 않는다(AGENTS 3). 원자 하나라도 겹치면 넣어 본 품목이다 —
 * `육류 , 가금류` 공고는 육류를 넣어 본 업체에게 첫 품목이 아니다.
 */
export function isFirstItem(history: BidBoardItemHistory, supplierPartyId: bigint, auctionAttemptId: bigint): boolean | null {
  const auctionItems = history.auctionItems.get(auctionAttemptId);
  const supplierItems = history.supplierItems.get(supplierPartyId);
  if (auctionItems === undefined || auctionItems.size === 0 || supplierItems === undefined) return null;
  for (const item of auctionItems) if (supplierItems.has(item)) return false;
  return true;
}

export const EMPTY_ITEM_HISTORY: BidBoardItemHistory = { auctionItems: new Map(), supplierItems: new Map() };
