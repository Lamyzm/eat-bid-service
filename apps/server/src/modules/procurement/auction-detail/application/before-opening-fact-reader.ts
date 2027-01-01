/**
 * @module 책임: 공고 상세 개찰 전 칸이 읽는 사실 셋 — 화면 장부에 마감 전 보인 값, 확장이 본 사업장마다의 넣은 금액, 마감 전 마지막 참여 수
 * 관측 — 의 port를 소유한다.
 */
import type { BaseRelativeBidRate, Money, Temporal } from "@eatbid/domain";

/** 장부가 남긴 방법 가운데 개찰 전 칸이 되살리는 넷이다. 아침 갱신(`morning-habit`)은 사업장 값 칸이 낸 값이 아니라 읽지 않는다. */
export type ServedValueMethod = "learned" | "segment-pick" | "market-pick" | "national-rule";

/**
 * 장부 한 줄이다. 업체 하나가 받은 값은 그 업체 줄이다. 업체가 빈 줄은 계정 전체에 보인 전국 규칙 1순위이거나, 업체로 이어지지 않은 사업장이 받은 번호의
 * 값이다. `baseRelativeRate`는 화면에 보인 기초금액 대비 %다(규칙 줄은 1순위). `methodVersion`은 그 값을 낸 모형이나 규칙의 판이다.
 */
export interface ServedValueRecord {
  readonly supplierPartyId: bigint | null;
  readonly method: ServedValueMethod;
  readonly methodVersion: string;
  readonly baseRelativeRate: BaseRelativeBidRate;
  readonly lastServedAt: Temporal.Instant;
}

export interface BeforeOpeningFactReader {
  /**
   * 그 계정 화면에 `before` 전에 보인 값 전부이고, 나중에 보인 것이 앞이다. 물은 업체의 줄과 업체가 빈 줄을 읽는다. 마지막 값만 내지 않는 까닭은 받은 번호의
   * 값이 보인 적이 있는지도 여기서 찾기 때문이다.
   */
  servedBefore(input: {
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
