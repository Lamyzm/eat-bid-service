/** @module 책임: 공고 개정본 하나의 예비가격 추첨 후보와 원천의 뽑힘 표시를 읽는 record와 조회 port를 정의한다(ADR 0134). */
import type { CanonicalDecimal, Money } from "@eatbid/domain";

export interface AuctionDrawCandidateRecord {
  /** 명단 줄의 `drawNumbers`가 가리키는 원천 순번 코드다. 셈하지 않으므로 숫자로 바꾸지 않는다. */
  readonly sequence: string;
  /**
   * 기초금액 대비 배율(소수 여섯째 자리)이다. 1을 넘을 수 있어 0~1로 닫힌 domain `Ratio`를 쓰지 않는다. wire는
   * `reservePriceRatioWireSchema`가 단위를 붙인다.
   */
  readonly baseRatio: CanonicalDecimal;
  readonly amount: Money;
  /** 원천이 표시한 뽑힘이다. 모르는 표시는 `false`가 아니라 null이다 — 표 수로 다시 계산하면 원천과 다른 공고가 있다(ADR 0134 결정 1). */
  readonly selected: boolean | null;
}

export interface AuctionDrawReader {
  /** 그 개정본의 후보를 원천 순서대로 낸다. 관측하지 못했으면 빈 배열이 아니라 null이다. */
  findByRevision(revisionId: bigint): Promise<readonly AuctionDrawCandidateRecord[] | null>;
}
