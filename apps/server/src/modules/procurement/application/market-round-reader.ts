/**
 * @module 책임: 최근 3개월 맞춤이 읽는 "등록 사업자가 넣은 최근 공고의 경쟁 투찰 배치" port를 정의한다.
 *
 * 공고 조회 port와 나눈 이유는 읽는 단위가 다르기 때문이다. 공고 조회는 한 회차의 관측이고, 이 port는 요청자의 사업자가 낸
 * 여러 회차를 한 번에 읽는다. 등록 판정과 같은 스냅샷에서 읽어야 방금 회수된 등록의 시장을 섞지 않는다.
 */
import type { BidRate, Temporal } from "@eatbid/domain";
import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { MarketRound } from "../domain/market-position-pick";
import type { SegmentTraits } from "../domain/segment-position-pick";

/**
 * 업체마다 읽은 시장 회차 하나다. B0는 경쟁 배치만 쓰고, 이번 달 선정이 V6이거나 값 모델 목록을 그리는 요청은 같은 회차의 특징으로 V6를
 * 고른다(ADR 0124). 같은 회차를 V6가 따로 다시 읽지 않게 하려고 한 줄에 함께 싣는다 — V6 자기 공고는 B0 시장과 같은 정의다(ADR 0122 결정 3).
 */
export interface FirmMarketRound extends MarketRound {
  readonly auctionAttemptId: bigint;
  /** 개찰 KST 달 `YYYY-MM`이다. V6는 (개찰 달, 공고 번호) 순으로 곡선을 더해야 실험실과 같은 칸이 이긴다. */
  readonly openedMonthKst: string;
  readonly traits: SegmentTraits;
}

export interface MarketRoundQuery {
  readonly supplierPartyIds: readonly bigint[];
  readonly floorRate: BidRate;
  /** 개찰 시각 창 `[openedFrom, openedBefore)`이다. 창의 양끝은 use case가 주입된 clock으로 정한다(AGENTS 17). */
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
}

export interface MarketRoundReader {
  /**
   * 창 안에 개찰된 그 하한율 회차 가운데 `supplierPartyIds` 업체가 하나라도 낸 회차를, 그 업체들의 투찰을 뺀 경쟁 투찰 배치로
   * 돌려준다. 회차마다 마지막 revision의 투찰만 쓴다 — 분석 스크립트(`sql/10`)와 같은 정의라야 검증 수치가 이 계산의 근거가 된다.
   */
  findRounds(snapshot: TransactionHandle, query: MarketRoundQuery): Promise<readonly MarketRound[]>;
  /**
   * 업체마다 그 업체 하나로 `findRounds`에 물은 것과 같은 시장을 한 번에 돌려준다. 업체마다 따로 물으면 요청 하나의 문장 수가 계정의 업체
   * 수에 비례해 는다(#1046). 다른 업체의 투찰은 그 업체의 경쟁 배치에 남는다 — 업체 묶음 시장(`findRounds`)과 다르다. 물은 업체는 모두
   * 열쇠로 있고, 시장이 없으면 빈 목록이다.
   */
  findRoundsByFirm(snapshot: TransactionHandle, query: MarketRoundQuery): Promise<ReadonlyMap<bigint, readonly FirmMarketRound[]>>;
}
