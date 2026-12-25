/**
 * @module 책임: 공고 상세 개찰 전 칸이 읽는 사실 셋 — 화면 장부에 마감 전 보인 마지막 값, 확장이 본 사업장마다의 넣은 금액, 마감 전 마지막 참여 수
 * 관측 — 의 port를 소유한다.
 */
import type { BaseRelativeBidRate, Money, Temporal } from "@eatbid/domain";

/** 장부가 남긴 방법 가운데 개찰 전 칸이 되살리는 넷이다. 아침 갱신(`morning-habit`)은 사업장 값 칸이 낸 값이 아니라 읽지 않는다. */
export type ServedValueMethod = "learned" | "segment-pick" | "market-pick" | "national-rule";

/**
 * 장부 한 줄이다. 업체 칸(학습·구간·업체 맞춤)은 그 업체 줄이고, 전국 규칙은 업체 없는 계정 줄이다. `baseRelativeRate`는 화면에 보인 기초금액 대비
 * %다(규칙 줄은 1순위).
 */
export interface ServedValueRecord {
  readonly supplierPartyId: bigint | null;
  readonly method: ServedValueMethod;
  readonly baseRelativeRate: BaseRelativeBidRate;
  readonly lastServedAt: Temporal.Instant;
  /** `값 받기`로 받은 값이다(ADR 0147). 장부의 방법은 `learned`지만 K2가 고른 값이라고 말하지 않는다. */
  readonly received?: true;
}

export interface BeforeOpeningFactReader {
  /**
   * 그 계정 화면에 `before` 전에 보인 값 가운데 업체마다 가장 나중 줄 하나, 그리고 전국 규칙 계정 줄 가운데 가장 나중 줄 하나다. 업체 칸은 물은 업체만
   * 읽는다.
   */
  lastServedBefore(input: {
    readonly workspaceId: bigint;
    readonly auctionAttemptId: bigint;
    readonly before: Temporal.Instant;
    readonly supplierPartyIds: readonly bigint[];
  }): Promise<readonly ServedValueRecord[]>;
  /** 사업장마다 확장이 이 공고에서 본 가장 나중 넣은 금액이다. 본 적 없는 사업장은 map에 없다. */
  submittedAmounts(input: {
    readonly registeredBusinessIds: readonly bigint[];
    readonly auctionAttemptId: bigint;
  }): Promise<ReadonlyMap<bigint, Money>>;
  /** `before` 전에 관측한 가장 나중 참여 수다. 관측이 없으면 null이다(그 공고의 전국 규칙은 계산 전이다). */
  participationBefore(input: {
    readonly auctionAttemptId: bigint;
    readonly before: Temporal.Instant;
  }): Promise<{ readonly bidCount: number; readonly observedAt: Temporal.Instant } | null>;
}
