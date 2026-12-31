/**
 * @module 책임: 계정의 사업장 × 공고 값을 묻는 관문의 꼴을 소유한다. 목록·상세·확장은 이 관문 하나에 묻고, 어느 규칙이 답하는지는 조립이 정한다
 * (ADR 0142 결정 9, ADR 0148 결정 10).
 */
import type { DecideAccountValuesInput } from "./account-value-request";
import type { AccountValues } from "./account-values";

/** 조립이 스위치를 보고 고른 구현 하나를 넣는 token이다. */
export const ACCOUNT_VALUE_GATE = Symbol("ACCOUNT_VALUE_GATE");

export interface AccountValueGate {
  /** `EATBID_VALUE_SPLIT`이다. 꺼져 있으면 배정 표를 읽지도 쓰지도 않는다. */
  readonly enabled: boolean;
  /**
   * 사업장이 이만큼인 계정의 값을 배정이 정하는가다. 참이면 나누기 전 값을 싣는 옛 칸을 꺼야 한다 — 그 값이 화면과 장부에 남으면 다음 요청이 켜기
   * 전에 본 공고로 읽는다.
   */
  replacesOwnValues(businessCount: number): boolean;
  /** 값을 정한다. 새로 정한 값은 저장이 끝난 뒤에 돌려준다. */
  decide(input: DecideAccountValuesInput): Promise<AccountValues>;
}
