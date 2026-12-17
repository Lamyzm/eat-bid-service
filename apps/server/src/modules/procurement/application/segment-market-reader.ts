/**
 * @module 책임: 값 모델 V6가 읽는 세 가지(업체 자기 지난 공고와 그 특징, 같은 창 전국 공고의 참여 수 집계, 대상 공고의 특징) port를
 * 정의한다.
 *
 * B0의 `MarketRoundReader`와 나눈 이유는 V6만 공고 특징과 시장 전체 집계를 읽기 때문이다. B0 경로에 열을 더하면 고객 값 경로의 조회가
 * 같이 무거워진다. 공고 정의(가장 늦게 관측한 revision, 예정÷기초 0.969~1.031, 투찰률 0~200)는 B0와 같아야 두 모델의 성적을 같은
 * 공고 위에서 비교할 수 있다.
 */
import type { BidRate, Money, Temporal } from "@eatbid/domain";
import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import type { ParticipationTable, SegmentRound, SegmentTraits } from "../domain/segment-position-pick";

export interface SegmentWindowQuery {
  readonly floorRate: BidRate;
  /** 개찰 시각 창 `[openedFrom, openedBefore)`다. 창의 양끝은 use case가 주입된 clock으로 정한다(AGENTS 17). */
  readonly openedFrom: Temporal.Instant;
  readonly openedBefore: Temporal.Instant;
}

/** 대상 공고 하나의 특징이다. 하한율이 관측되지 않았으면 `null`이다. */
export interface SegmentTarget {
  readonly auctionAttemptId: bigint;
  readonly floorRate: BidRate | null;
  readonly baseAmount: Money | null;
  readonly traits: SegmentTraits;
}

export interface SegmentMarketReader {
  /**
   * 창 안에 개찰된 그 하한율 공고 가운데 업체가 마지막 revision에 투찰한 공고를, 업체 투찰을 뺀 경쟁 배치와 공고 특징으로 돌려준다.
   * 순서는 (개찰 KST 달, 공고 번호)다 — 곡선을 더하는 순서가 실험실과 같아야 같은 기대의 칸에서 같은 배수가 이긴다.
   */
  findFirmRounds(snapshot: TransactionHandle, query: SegmentWindowQuery & { readonly supplierPartyId: bigint }): Promise<readonly SegmentRound[]>;

  /** 창 안 그 하한율 전국 공고의 기관·참가제한지역·공고지역별 공고 수와 투찰 수 합이다. 업체와 무관하다. */
  findParticipation(snapshot: TransactionHandle, query: SegmentWindowQuery): Promise<ParticipationTable>;

  /** 대상 공고들의 마지막 revision 특징이다. 없는 공고는 결과에 없다. */
  findTargets(snapshot: TransactionHandle, auctionAttemptIds: readonly bigint[]): Promise<readonly SegmentTarget[]>;
}
