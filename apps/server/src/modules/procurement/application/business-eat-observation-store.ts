/**
 * @module 책임: 등록 사업장 하나가 eaT 공고 하나에서 관측한 판정·넣은 금액의 모양과 그 저장 port를 소유한다(ADR 0078 결정 7, #272).
 */
import type { Money, Temporal } from "@eatbid/domain";

/** eaT가 그 업체에게 낸 판정이다. 사유는 eaT 글 그대로이고, 넣을 수 있으면 없다. */
export type EatBidAbility = { readonly able: true } | { readonly able: false; readonly reason: string | null };

export interface BusinessEatObservation {
  readonly workspaceId: bigint;
  readonly registeredBusinessId: bigint;
  readonly auctionAttemptId: bigint;
  readonly ability: EatBidAbility;
  /** eaT가 그 업체의 투찰로 가진 입찰금액이다. 아직 안 넣었으면 null이다. */
  readonly submittedAmount: Money | null;
  /** Server 시계의 시각이다. */
  readonly observedAt: Temporal.Instant;
}

/**
 * 같은 사업장·공고·판정·사유·금액은 한 줄이다. 다시 남기면 마지막 시각과 횟수만 고치고, 내용이 바뀌면 새 줄이다. 화면 장부와 달리
 * 실패를 삼키지 않는다 — 관측을 남기는 것이 이 요청의 전부라, 못 남겼으면 확장이 실패로 알아야 다음에 다시 보낸다.
 */
export interface BusinessEatObservationStore {
  record(observation: BusinessEatObservation): Promise<void>;
}
