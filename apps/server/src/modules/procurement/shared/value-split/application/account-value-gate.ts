/**
 * @module 책임: 계정의 사업장 × 공고 값을 묻는 관문의 꼴을 소유한다. 목록·상세·확장은 이 관문 하나에 묻는다(ADR 0148, ADR 0153).
 */
import type { DecideAccountValuesInput } from "./account-value-request";
import type { AccountValues } from "./account-values";

/** 조립이 번호표 구현을 넣는 token이다. */
export const ACCOUNT_VALUE_GATE = Symbol("ACCOUNT_VALUE_GATE");

export interface AccountValueGate {
  /** 값을 정한다. 새로 정한 값은 저장이 끝난 뒤에 돌려준다. */
  decide(input: DecideAccountValuesInput): Promise<AccountValues>;
}
