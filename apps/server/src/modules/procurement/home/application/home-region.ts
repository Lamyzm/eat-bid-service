/**
 * @module 책임: 고른 사업장이 넣은 공고가 가장 많은 공고지역 시도를 홈 줄 사실에서 고른다(#1182). 홈 전국 현황판이 시군구 타일을 이 시도로 연다.
 */
import type { CodeReferenceRecord } from "../../application/auction-reader";
import type { MyHomeRosterFactRecord } from "../../application/my-home-reader";

/** 고른 시도와 그 표본이다. 화면이 이름을 그리도록 use case가 코드 참조를 붙인다. */
export interface MyHomeRegionRecord {
  readonly sido: CodeReferenceRecord;
  readonly auctionCount: number;
  /** 시도를 읽은 공고 전체 수다. */
  readonly countedAuctions: number;
}

export interface MyHomeSidoTally {
  readonly sidoId: bigint;
  readonly auctionCount: number;
  readonly countedAuctions: number;
}

/**
 * 공고 단위로 센다 — 사업장 여럿이 넣은 공고도 하나다. 수가 같으면 코드값 id가 작은 쪽을 골라 같은 자료에 같은 답을 낸다. 공고지역을 번역하지 못한
 * 공고는 빼고 표본에도 넣지 않는다. 하나도 읽지 못했으면 null이다 — 다른 지역으로 메우지 않는다(AGENTS 3).
 */
export function homeSidoTallyOf(
  facts: readonly Pick<MyHomeRosterFactRecord, "auctionAttemptId" | "supplierPartyId" | "auctionSidoId">[],
  supplierPartyIds: readonly bigint[],
): MyHomeSidoTally | null {
  const parties = new Set(supplierPartyIds);
  const sidoByAuction = new Map<bigint, bigint>();
  for (const fact of facts) {
    if (fact.auctionSidoId !== null && parties.has(fact.supplierPartyId)) sidoByAuction.set(fact.auctionAttemptId, fact.auctionSidoId);
  }
  const counts = new Map<bigint, number>();
  for (const sidoId of sidoByAuction.values()) counts.set(sidoId, (counts.get(sidoId) ?? 0) + 1);

  let most: { readonly sidoId: bigint; readonly auctionCount: number } | null = null;
  for (const [sidoId, auctionCount] of counts) {
    const ahead = most === null || auctionCount > most.auctionCount || (auctionCount === most.auctionCount && sidoId < most.sidoId);
    if (ahead) most = { sidoId, auctionCount };
  }
  return most === null ? null : { ...most, countedAuctions: sidoByAuction.size };
}
