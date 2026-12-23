/**
 * @module 책임: 홈이 말하는 `내 지역` — 고른 사업장이 최근 1년에 넣은 공고가 가장 많은 공고지역 시도 — 의 표본과 record를 소유한다(#1182). 홈 전국
 * 현황판이 시군구 타일을 이 시도로 연다.
 */
import type { CodeReferenceRecord } from "../../application/auction-reader";

/** 고른 시도와 그 표본이다. 공고 단위로 센다 — 사업장 여럿이 넣은 공고도 하나다. */
export interface MyHomeSidoTally {
  readonly sidoId: bigint;
  readonly auctionCount: number;
  /** 시도를 읽은 공고 전체 수다. */
  readonly countedAuctions: number;
}

/** 화면이 이름을 그리도록 시도의 코드 참조를 붙인 것이다. */
export interface MyHomeRegionRecord extends Omit<MyHomeSidoTally, "sidoId"> {
  readonly sido: CodeReferenceRecord;
}
