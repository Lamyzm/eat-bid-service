/**
 * @module 책임: 확인 대상 또는 값 받는 업체 하나의 활성 재생 성적(`mart.value_model_score`)을 읽는 port와 그 record를 정의한다(#444, ADR 0090 결정 6).
 *
 * record는 mart 줄을 모델마다 그대로 싣는다. 그달 어느 모델을 eatbid 값으로 고를지와 판정은 use case가 한다 — reader는 사실만 옮긴다.
 */
import type { Temporal } from "@eatbid/domain";

import type { ReplayFigures, StatisticInterval } from "../domain/value-check-verdict";

export type ValueModelId = "b0" | "k2" | "v6";

/** 한 달 × 한 모델 줄이다. 모델 값을 내지 못한 달(`computed`가 아님)은 모델 숫자가 없다. */
export interface ValueCheckScoreRowRecord {
  /** 개찰 달(KST) `YYYY-MM`이다. */
  readonly month: string;
  readonly modelId: ValueModelId;
  readonly auctionCount: number;
  /**
   * mart 줄의 결과다. `below-memory-minimum`은 그 달 기억 공고가 문턱보다 적었고, `no-model`은 그 개찰 달의 모형이 없다. 모델별 화면이
   * 빈칸 대신 이유를 적는 데 쓴다(#1041).
   */
  readonly outcome: "computed" | "below-memory-minimum" | "no-model";
  readonly actual: ReplayFigures;
  readonly model: null | (ReplayFigures & {
    readonly modelVersion: string;
    readonly winsDifference: StatisticInterval;
    readonly amountDifference: StatisticInterval;
  });
}

export interface ValueCheckScoreRecord {
  readonly buildId: bigint;
  /** 줄마다 계산 버전과 시각이 있다. 한 대상의 줄은 한 회차가 함께 계산하므로 가장 늦은 시각과 그 버전을 근거로 쓴다. */
  readonly calculationVersion: string;
  readonly computedAt: Temporal.Instant;
  readonly rows: readonly ValueCheckScoreRowRecord[];
}

/**
 * 업체 하나의 성적 줄이 읽기 계약(소수 자릿수·시각 꼴)을 어겼다. 성적이 없는 것(null)과 다르다 — 없음으로 답하면 선정이 전국 1등으로 정해져 다른
 * 방식의 금액이 그 업체 값으로 나간다(#1308). 로그에는 이 이름만 남고 업체는 남지 않는다.
 */
export class ValueCheckScoreRowsInvalid extends Error {
  constructor(cause: unknown) {
    super("Value check score rows of a firm violate the read contract", { cause });
    this.name = "ValueCheckScoreRowsInvalid";
  }
}

export interface ValueCheckScoreReader {
  /** 활성 성적 build에 그 대상 줄이 없으면 null이다. */
  readActive(valueCheckTargetId: bigint): Promise<ValueCheckScoreRecord | null>;
  /** 업체 번호로 읽는다. 값 받는 업체의 이번 달 선정(ADR 0124)이 쓴다. 끝 12달만 낸다(#1041). 줄이 없으면 null이고, 줄이 계약을 어기면 던진다. */
  readActiveForFirm(supplierPartyId: bigint): Promise<ValueCheckScoreRecord | null>;
  /**
   * 업체 묶음을 한 번에 읽는다. 물은 업체는 모두 열쇠로 있고, 성적이 없으면 null이다. 줄이 계약을 어긴 업체는 던지지 않고 그 업체의 답만
   * `ValueCheckScoreRowsInvalid`다 — 한 업체 때문에 같은 계정의 다른 업체 값까지 비지 않게 한다(#1323). 읽기 자체가 실패하면 던진다.
   */
  readActiveForFirms(supplierPartyIds: readonly bigint[]): Promise<ReadonlyMap<bigint, ValueCheckScoreRecord | ValueCheckScoreRowsInvalid | null>>;
}
