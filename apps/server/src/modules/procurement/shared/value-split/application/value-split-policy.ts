/**
 * @module 책임: 값을 나누는 범위(한 계정, 공고 전체)마다 달라지는 것 — 공고마다 사업장이 볼 값, 열거나 받기 전 값을 감추는가 — 의 꼴을 정의한다(ADR 0142·0147).
 */
import type { AccountValueRecord } from "../../../application/decide-business-value";
import type { DecideAccountValuesInput } from "./account-value-request";
import type { SplitTarget } from "./plan-auction-assignments";

/** 공고 → 등록 사업장 → 값이다. 나누기를 켜기 전에 본 공고는 빠진다. */
export type ValuesByAuction = ReadonlyMap<bigint, ReadonlyMap<bigint, AccountValueRecord>>;

export interface ValueSplitPolicy {
  /**
   * 이 계정에서, 열거나 받기 전의 공고에 업체 값을 보이지 않아야 하는가다. 사업장 값 칸 밖의 옛 맞춤 칸도 이 답을 따른다 — 거기서 값이 먼저 보이면 화면
   * 장부에 남아 그 공고가 나누기를 켜기 전에 본 공고로 읽힌다.
   */
  hidesValues(businessCount: number): boolean;
  /** 물은 공고마다의 값이다. 묻는 까닭이 열기나 받기면 새 배정을 남기고 그 값을 낸다. 배정을 읽거나 쓰지 못하면 던진다. */
  settleValues(input: DecideAccountValuesInput, targets: readonly SplitTarget[]): Promise<ValuesByAuction>;
}
