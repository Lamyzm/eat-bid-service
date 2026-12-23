/**
 * @module 책임: 지난 회차 하나에 값 방식 하나가 냈을 값 — 재생 방식(K2·V6·B0)은 재생 공고 줄의 배수, 전국 규칙은 마감 1시간 전 참여 수를 넣은
 * 운영 규칙의 1순위 자리 — 을 내는 규칙과 전국 규칙 재료 port를 소유한다(PDR-0036 결정 8, #1197).
 *
 * 어느 방식을 쓰라는 판정은 하지 않는다. 명단에 끼우는 eatbid 추천 값은 장부와 같은 `auction-ledger-replay`가 고르고, 여기서는 방식마다
 * 그 방식이 냈을 값만 낸다. 금액은 싣지 않는다 — 겹쳐 그리는 축이 기초금액 대비 %다(ADR 0074).
 */
import type { BaseRelativeBidRate, Temporal } from "@eatbid/domain";

import type { TransactionHandle } from "../../../platform/database/unit-of-work";
import { BID_POSITION_RULE, positionBaseRelativeRate, positionBids } from "../domain/bid-position-rule";
import { kstMonthOf } from "../domain/kst-month";
import { LEARNED_PICK_FLOOR_RATE } from "../domain/learned-pick-table";
import { multipleText } from "../domain/market-position-pick";
import type { SelectableValueModel } from "../domain/value-model-selection";
import type { FirmReplayRecord } from "./auction-ledger-replay";
import { baseRelativeOf } from "./auction-ledger-row";
import { ruleValueOf } from "./decide-business-value";
import type { ReplayAuctionFactRecord } from "./my-auction-replay-values";

/** 전국 규칙의 방식 id다. 값 모델 장부의 `전국 규칙` 줄이며 id는 형식만 보는 불투명 문자열이다(ADR 0114 결정 1). */
export const NATIONAL_RULE_MODEL_ID = "national";

/**
 * 방식 하나의 값이다. `won`·`belowFloor`는 재생 성적이 그 값으로 낸 결과(재생 낙찰)와 그 값이 하한 아래인지다 — 재생 결과가 없는 방식(전국
 * 규칙)은 null이다. 명단과 견주지 않은 값을 낙찰·하한미달로 추측하지 않는다(AGENTS 3).
 */
export type ModelValueRecord =
  | {
    readonly state: "value";
    readonly rate: BaseRelativeBidRate;
    readonly inSample: boolean;
    readonly won: boolean | null;
    readonly belowFloor: boolean | null;
  }
  | { readonly state: "none"; readonly reason: "not-offered" | "not-computed" };

const NOT_OFFERED: ModelValueRecord = { state: "none", reason: "not-offered" };

/**
 * 값이 실제 하한 아래인가다. 실제 하한은 하한율 × 예정가격을 기초금액 대비로 옮긴 값이라(장부 `floor`와 같은 식) 예정가격을 모르면(개찰 전·
 * 추첨 전) null이다. 배수(하한율 × 기초금액 기준)만 보고 정하지 않는다 — 예정가격이 기초금액과 달라 같은 배수도 하한 위·아래가 갈린다.
 */
function belowFloorOf(rate: BaseRelativeBidRate, fact: OpenedAuctionFact): boolean | null {
  if (fact.floorRate === null || fact.plannedAmount === undefined || fact.plannedAmount === null) return null;
  const floor = baseRelativeOf(fact.floorRate, fact.plannedAmount, fact.baseAmount);
  return floor === null ? null : scaledRate(rate) < scaledRate(floor);
}

/** 기초금액 대비 %(소수 넷째) 글을 정수로 옮겨 견준다. */
function scaledRate(rate: BaseRelativeBidRate): bigint {
  const [whole, fraction = ""] = rate.split(".");
  return BigInt(`${whole}${fraction.padEnd(4, "0").slice(0, 4)}`);
}
const NOT_COMPUTED: ModelValueRecord = { state: "none", reason: "not-computed" };

/** 활성 회차 요약에 든 개찰 회차 하나의 전국 규칙 재료다. */
export interface NationalRuleRoundRecord {
  readonly auctionAttemptId: bigint;
  /** 그 회차 개정본의 마감 시각이다. 관측되지 않았으면 null이고 대역을 고를 기준 시각이 없다. */
  readonly deadlineAt: Temporal.Instant | null;
  /**
   * 마감 1시간 전까지 들어온 투찰 수다. 명단이 관측되지 않았거나, 발행된 줄이 명단 수와 다르거나, 투찰 시각을 모르는 줄이 있으면 null이다 —
   * 모르는 줄을 빼고 세면 실제보다 낮은 대역을 고른다(AGENTS 3).
   */
  readonly bidsBeforeCutoff: number | null;
}

export interface NationalRuleRoundReader {
  /**
   * 물은 회차 가운데 그 회차 요약 build에 있고 격리되지 않았으며 개찰한 것만 낸다. 회차 사실과 같은 build를 받아 같은 개정본의 명단을 센다.
   * 사업장 소유 판정과 같은 스냅샷에서 부른다.
   */
  find(snapshot: TransactionHandle, roundSummaryBuildId: bigint, auctionAttemptIds: readonly bigint[]): Promise<readonly NationalRuleRoundRecord[]>;
}

/** 개찰한 회차의 사실이다. 개찰 전 회차는 지난 값이 없다 — 이번 공고 값은 값 칸(`include=value-models`)이 낸다. */
export type OpenedAuctionFact = ReplayAuctionFactRecord & { readonly openedAt: Temporal.Instant };

/**
 * 재생 방식 하나의 값이다. 재생 성적 build가 그 업체·공고·방식에 줄을 썼으면 그 배수를 같은 식(`positionBaseRelativeRate`)으로 %로 옮긴다 —
 * eatbid 추천 값(`replayOf`)과 같은 식이라 선정 방식의 칸은 eatbid 추천 값과 같은 %다. 하한율을 관측했는데 90%가 아니면 드리지 않는 값,
 * 줄이 없으면(그 업체가 넣지 않은 회차, 기억 문턱 미달, 보관 모형 없음) 계산 전이다.
 */
export function replayModelValueOf(fact: OpenedAuctionFact | undefined, firm: FirmReplayRecord | undefined, modelId: SelectableValueModel): ModelValueRecord {
  if (fact?.floorRate !== undefined && fact.floorRate !== null && fact.floorRate !== LEARNED_PICK_FLOOR_RATE) return NOT_OFFERED;
  if (fact === undefined || fact.floorRate === null) return NOT_COMPUTED;
  const round = firm?.rounds.get(fact.auctionAttemptId)?.get(modelId);
  if (round === undefined) return NOT_COMPUTED;
  const rate = positionBaseRelativeRate(fact.floorRate, multipleText(round.multipleTenThousandths));
  return {
    state: "value",
    rate,
    inSample: round.inSample,
    won: round.won,
    belowFloor: belowFloorOf(rate, fact),
  };
}

/**
 * 전국 규칙의 지난 값이다. 고객 값과 같은 운영 규칙(`positionBids` → `ruleValueOf`)에 참여 수로 마감 1시간 전까지 들어온 투찰 수를 넣는다.
 * 규칙 표가 대역을 정의한 수가 바로 이 수이고(실험 기록 2026-10-07 §4), 마감 1시간 전에 eaT 목록이 이미 보이던 값이라 입찰 시점 관측값에만
 * 조건화한다(ADR 0027·0062). 관측 시각을 마감 1시간 전으로 두므로 보정표를 타지 않는다.
 *
 * 88% 공고는 규칙 표에 칸이 있어도 드리지 않는다 — 고객 값과 같은 정책이다(ADR 0089 결정 7). 표본 안은 규칙이 학습한 달(`trainedThrough`까지)이다.
 */
export function nationalRuleValueOf(fact: OpenedAuctionFact | undefined, round: NationalRuleRoundRecord | undefined): ModelValueRecord {
  if (fact?.floorRate !== undefined && fact.floorRate !== null && fact.floorRate !== LEARNED_PICK_FLOOR_RATE) return NOT_OFFERED;
  if (fact === undefined || round === undefined || round.deadlineAt === null) return NOT_COMPUTED;
  const cutoff = round.deadlineAt.subtract({ hours: 1 });
  const value = ruleValueOf(positionBids({
    baseAmount: fact.baseAmount,
    floorRate: fact.floorRate,
    participation: round.bidsBeforeCutoff === null ? null : { bidCount: round.bidsBeforeCutoff, observedAt: cutoff },
    deadlineAt: round.deadlineAt,
  }));
  if (value.kind === "value") {
    return {
      state: "value",
      rate: value.position.baseRelativeRate,
      inSample: kstMonthOf(fact.openedAt) <= BID_POSITION_RULE.trainedThrough,
      won: null,
      belowFloor: null,
    };
  }
  return value.kind === "not-offered" ? NOT_OFFERED : NOT_COMPUTED;
}
