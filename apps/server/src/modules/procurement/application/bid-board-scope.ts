/**
 * @module 책임: 넣을 공고의 조건(사업장·참가제한지역·품목·찾기·마감 칩)과 사업장 소유 확인, 그 조건을 목록 reader가 받는 지역 코드 집합으로
 * 닫는 규칙을 소유한다. 목록·조건 건수·바뀐 줄 세 use case가 이 한 곳을 써서 같은 공고 집합을 말한다.
 */
import type { AuctionItemAtom } from "@eatbid/contracts";

import type { BusinessAreaRecord } from "./business-area-reader";

/** 마감 칩이다. 공개 계약의 enum과 같은 값이다. */
export type BidBoardDue = "today" | "3d" | "7d" | "30d";

export interface BidBoardConditions {
  /** 고른 등록 사업장이다. null이면 계정의 활성 등록 사업장 전부다. */
  readonly businessIds: readonly bigint[] | null;
  /** 고른 참가제한지역 code value id다. null이면 사업장 지역 전부다. 사업장 지역 밖의 값은 넓히지 않고 버려진다. */
  readonly eligibilityAreaIds: readonly bigint[] | null;
  readonly itemAtoms: readonly AuctionItemAtom[] | null;
  readonly includeUnknownItem: boolean;
  readonly searchText: string | null;
  /** null이면 30일 창 전체다. */
  readonly due: BidBoardDue | null;
}

export const NO_BID_BOARD_CONDITIONS: BidBoardConditions = {
  businessIds: null,
  eligibilityAreaIds: null,
  itemAtoms: null,
  includeUnknownItem: false,
  searchText: null,
  due: null,
};

/**
 * 요청한 사업장이 요청 계정의 활성 등록 사업장이 아니다. 화면이 고를 수 있게 보여 준 값만 오더라도 서버가 확인한다 — 남의 사업장 id로 그
 * 사업장의 지역 시장과 값 칸을 펼치면 안 된다. controller가 403으로 바꾼다.
 */
export class BidBoardBusinessNotOwned extends Error {
  constructor(readonly businessIds: readonly bigint[]) {
    super("요청한 사업장이 이 계정의 등록 사업장이 아니다");
    this.name = "BidBoardBusinessNotOwned";
  }
}

export interface BidBoardScope {
  /** 계정의 활성 등록 사업장 전부다(등록 순). 조건 건수의 사업장 칸이 고르지 않은 사업장도 세려면 필요하다. */
  readonly allBusinesses: readonly BusinessAreaRecord[];
  /** 고른 사업장이다(등록 순). 고르지 않았으면 전부다. */
  readonly businesses: readonly BusinessAreaRecord[];
  /** 고른 참가제한지역을 사업장 지역 전체와 겹친 집합이다. 고르지 않았으면 사업장 지역 전체다. */
  readonly areaIds: readonly bigint[];
  /**
   * 목록 reader에 넘길 지역이다 — 고른 사업장 지역 ∩ 고른 참가제한지역. 비었으면 목록이 없다. 빈 배열을 reader에 넘기면 "지역 미관측
   * 공고만"이 되어 사업장과 무관한 공고가 남으므로 호출자가 읽지 않는다.
   */
  readonly codeValueIds: readonly bigint[];
}

export function areaIdsOf(businesses: readonly BusinessAreaRecord[]): bigint[] {
  return [...new Set(businesses.flatMap((business) => business.areas.map((area) => area.codeValueId)))];
}

/**
 * 조건을 지역 집합으로 닫는다. 사업장 코드는 넓히지 않고 그대로 쓴다(경남/김해시를 받은 사업장에 경남/전체를 더하지 않는다, AGENTS 6).
 * 고른 참가제한지역은 사업장 지역과 겹친 것만 남긴다 — 화면이 보낸 지역으로 계정 밖 시장을 펼치지 않는다(PDR-0001).
 */
export function resolveBidBoardScope(all: readonly BusinessAreaRecord[], conditions: BidBoardConditions): BidBoardScope {
  const businesses = selectBusinesses(all, conditions.businessIds);
  const scopeAreas = areaIdsOf(all);
  const areaIds = conditions.eligibilityAreaIds === null
    ? scopeAreas
    : scopeAreas.filter((id) => conditions.eligibilityAreaIds?.includes(id) ?? false);
  const codeValueIds = areaIdsOf(businesses).filter((id) => areaIds.includes(id));
  return { allBusinesses: all, businesses, areaIds, codeValueIds };
}

function selectBusinesses(all: readonly BusinessAreaRecord[], businessIds: readonly bigint[] | null): readonly BusinessAreaRecord[] {
  if (businessIds === null) return all;
  const owned = new Set(all.map((business) => business.registeredBusinessId));
  const foreign = businessIds.filter((id) => !owned.has(id));
  if (foreign.length > 0) throw new BidBoardBusinessNotOwned(foreign);
  return all.filter((business) => businessIds.includes(business.registeredBusinessId));
}
