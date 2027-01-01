/**
 * @module 책임: 공고 장부(공고 × 사업장 한 줄)의 공개 응답 — 개찰 사실·이 공고 하한·낙찰·내 값·eatbid 값과 그 근거·분모 — 를 소유한다.
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { codeReferenceSchema } from "../../../values/code-reference";
import { moneyWireSchema } from "../../../values/money";
import { baseRelativeBidRateWireSchema, bidRateWireSchema } from "../../../values/rate";
import { maxRegisteredBusinesses } from "./business.resource";

/**
 * 장부의 값 하나다. 주 표시는 기초금액 대비 %다. 투찰(내 값, 낙찰 값)은 명단에 적힌 금액이고 %는 그 금액 ÷ 기초금액이다(#1604). 명단에 금액이 없는
 * 투찰은 투찰률 × 예정가격 ÷ 기초금액을 %로 하고, 원 금액은 하한·eatbid 값과 같이 `올림(기초금액 × % / 100)` 한 식으로만 만든다. 화면마다 금액을 따로
 * 만들면 같은 공고의 같은 값이 원 단위에서 갈린다(#307).
 */
export const auctionLedgerValueSchema = z.strictObject({
  rate: baseRelativeBidRateWireSchema,
  amount: moneyWireSchema,
}).meta({ id: "AuctionLedgerValue" });

/**
 * 개찰 결과다. eaT 낙찰 결정이 관측되면 그것이 결과다. 관측되지 않았으면 낙찰자는 개찰 1순위(RNK)가 아니라 하한 이상 투찰 중
 * 가장 낮은 투찰이고, 하한 이상 투찰이 없으면 유찰이다. 하한 이상이 한 업체뿐이면 단독입찰 허용안함 공고는 유찰, 처리 방법을
 * 관측하지 못한 공고는 판정 불가다. 하한율을 모르면 어느 쪽인지 가리지 않는다(AGENTS 3). `winning`은 예정가격이 관측되지 않아
 * 기초금액 대비 %로 옮길 수 없으면 null이다.
 */
export const auctionLedgerOutcomeSchema = z.discriminatedUnion("state", [
  z.strictObject({ state: z.literal("awarded"), winning: auctionLedgerValueSchema.nullable() }),
  z.strictObject({ state: z.literal("failed") }),
  z.strictObject({ state: z.literal("undetermined") }),
]).meta({ id: "AuctionLedgerOutcome" });

/**
 * 이 사업장이 넣은 값이다. 한 사업장이 같은 공고에 여러 줄을 냈으면 가장 낮은 줄이다. `belowFloor`는 하한율을 모르면 null이고,
 * `rate`는 예정가격을 모르면 null이다. `won`은 이 업체가 결과의 낙찰자라는 뜻이다(관측된 낙찰 결정, 없으면 하한 위 최저).
 */
export const auctionLedgerOwnBidSchema = z.strictObject({
  value: auctionLedgerValueSchema.nullable(),
  belowFloor: z.boolean().nullable(),
  won: z.boolean(),
}).meta({ id: "AuctionLedgerOwnBid" });

/**
 * eatbid 값 칸이다. 값은 그 공고의 개찰 달보다 먼저 계산해 둔 학습 맞춤 값이다(ADR 0076). 값이 없을 때의 까닭은 둘뿐이다 —
 * `outside-pass`는 그 개찰 달에 이 사업장이 계정의 이용권 기간 밖이었거나, 이용권 안이어도 그 계정의 값 받는
 * 업체가 아니었다는 뜻이고(ADR 0090 결정 10), `not-computed`는 이용권 안이었지만 그
 * 공고에 계산한 값이 없다는 뜻이다(하한율 90이 아님·기초금액 미관측·값 줄 없음·공고 입력이 바뀜). 화면 낱말 `입금 확인 전`·`계산 전`과
 * 일대일이다(docs/product/ui-words.md).
 */
export const auctionLedgerEatbidSchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("value"),
    value: auctionLedgerValueSchema,
    /** 값을 만든 학습 모형의 판(가중치 sha256 앞 12자리)이다. */
    modelVersion: z.string().min(1).max(32),
  }),
  z.strictObject({ state: z.literal("none"), reason: z.enum(["outside-pass", "not-computed"]) }),
]).meta({ id: "AuctionLedgerEatbid" });

/**
 * 이용권 전 값이다. 이 사업장이 그 개찰 달에 이용권이 없었지만, 그 공고의 개찰 달 모형이 그 달보다 앞선 자료로만 학습해 미리 낸
 * 값이 있으면 싣는다(ADR 0076). 실제로 받은 값이 아니므로 `eatbid`(이용권 판정)는 그대로 `outside-pass`이고, 성적의 합계에는 넣지
 * 않는다. 지금 계산식으로 다시 고른 값은 싣지 않는다. 근거로 모형 판과 학습 기간을 함께 싣는다(AGENTS 8).
 */
export const auctionLedgerBeforePassSchema = z.strictObject({
  value: auctionLedgerValueSchema,
  /** 값을 만든 학습 모형의 판(가중치 sha256 앞 12자리)이다. */
  modelVersion: z.string().min(1).max(32),
  /** 모형이 학습한 자료의 첫 달과 끝 달(개찰 KST 달)이다. 끝 달은 언제나 이 공고의 개찰 달보다 앞선다. */
  trainingFromMonth: kstMonthTextSchema,
  trainingThroughMonth: kstMonthTextSchema,
}).meta({ id: "AuctionLedgerBeforePass" });

/**
 * 지금 방식으로 다시 계산한 eatbid 값이다(PDR-0034, ADR 0128). 개찰이 끝난 공고마다 그 개찰 달의 `이번 달 선정` 모델(그 달 앞 6달 재생
 * 성적으로 정한다, ADR 0124)이 그 공고에 냈을 값이고, 그 모델 값이 없으면 그 업체 B0 값이다. 모델은 그 공고 마감 전에 관측할 수 있던
 * 자료만 쓴다(ADR 0027·0062). `won`은 실제 예정가격과 다른 업체의 실제 투찰을 그대로 두고 이 값을 넣었다면 낙찰했나이고, `inSample`은
 * 그 개찰 달이 그 모델을 고르거나 학습할 때 본 달이라는 뜻이다(표본 안, 낙관이 끼어 있다).
 *
 * 이용권과 상관없이 싣는다 — 지난 공고의 값이다. 값이 없을 때의 까닭은 둘이다: `not-offered`는 하한 90%가 아닌 공고(eatbid가 값을
 * 드리지 않는 공고, ADR 0089 결정 7), `not-computed`는 재생 성적이 그 공고를 아직 다시 계산하지 않았거나 기록이 모자라 모델이 값을 내지
 * 못한 공고다. 실제로 화면에 보인 값(`eatbid`)과 섞지 않는다.
 */
export const auctionLedgerReplaySchema = z.discriminatedUnion("state", [
  z.strictObject({
    state: z.literal("value"),
    value: auctionLedgerValueSchema,
    /**
     * 값을 낸 모델이다. 모델 목록의 권위는 값 모델 장부다(ADR 0090 결정 4). `national`은 K2가 있는 사업장이 없어 전국 규칙으로 받은 번호표의
     * 값이고, 번호표를 켠 서버만 낸다(ADR 0148 결정 9).
     */
    modelId: z.enum(["k2", "v6", "b0", "national"]),
    won: z.boolean(),
    inSample: z.boolean(),
  }),
  z.strictObject({ state: z.literal("none"), reason: z.enum(["not-offered", "not-computed"]) }),
]).meta({ id: "AuctionLedgerReplay" });

/**
 * 낙찰 업체다. 관측된 낙찰 결정이 있으면 그 업체, 없으면 하한 위 최저를 낸 업체다 — 결과(`outcome`)와 같은 길로 고른다. 이름은 그
 * 업체의 가장 최근 명단 줄 라벨이며 표시용이다(AGENTS 2). 관측되지 않았으면 null이다.
 *
 * `supplierPartyId`는 업체를 묶는 열쇠다 — 이름으로 묶으면 같은 이름의 다른 업체가 합쳐진다(AGENTS 2). `include=winner-party`로
 * 부를 때만 싣는다. 늘 실으면 이 key를 모르는 옛 web이 strict 응답 검증으로 장부를 통째로 거부한다(#1119).
 */
export const auctionLedgerWinnerSchema = z.strictObject({
  name: z.string().min(1).max(512).nullable(),
  supplierPartyId: positiveBigintTextSchema.optional(),
}).meta({ id: "AuctionLedgerWinner" });

export const auctionLedgerRowSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  businessId: positiveBigintTextSchema,
  openedAt: instantTextSchema,
  /** 개찰 시각의 KST 달이다. 이용권은 이 달 단위로 판정한다. */
  openedMonth: kstMonthTextSchema,
  organization: z.strictObject({
    organizationId: positiveBigintTextSchema,
    /** 기관 코드에 매달린 가장 나중 관측 라벨이다. 이름은 정체성이 아니다(AGENTS 2). */
    label: z.string().min(1).max(200).nullable(),
  }),
  displayBidNo: z.string().min(1).max(64).nullable(),
  title: z.string().min(1).max(500).nullable(),
  /** 공고가 적은 품목 라벨 관측이고 품목 코드가 아니다. 계정 장부를 `include=item`으로 부를 때만 싣고, 관측이 없으면 null이다(#1182). */
  itemLabel: z.string().min(1).max(512).nullable().optional(),
  baseAmount: moneyWireSchema,
  floorRate: bidRateWireSchema.nullable(),
  /** 이 공고 하한(개찰 때 예정가격으로 정해짐)이다. 하한율이나 예정가격을 모르면 null이다. */
  floor: auctionLedgerValueSchema.nullable(),
  /** 명단 줄 수다. 복기·명단 화면과 같은 셈이다. */
  bidderCount: nonNegativeCountSchema,
  outcome: auctionLedgerOutcomeSchema,
  /** 이 사업장이 넣지 않은 공고면 null이다. */
  own: auctionLedgerOwnBidSchema.nullable(),
  eatbid: auctionLedgerEatbidSchema,
  // 기관별 장부를 `include=winner`·`include=winner-party`로 부를 때만 싣는다. 낙찰이 아니거나 하한 위 최저를 둘 이상이 같은 값으로 내 누가 땄는지 가릴 수
  // 없으면 null이다 — 같은 값의 추첨은 eaT가 하고 장부는 그 결과를 관측하지 못한다.
  winner: auctionLedgerWinnerSchema.nullable().optional(),
  // 사업장별 장부를 `include=before-pass`로 부를 때만 싣는다. 이용권 안이거나 미리 낸 값이 없으면 null이다.
  beforePass: auctionLedgerBeforePassSchema.nullable().optional(),
  // 사업장별 장부를 `include=report`로 부를 때만 싣는다. 그 회차 요약에 낙찰방식 코드가 관측되지 않았으면 null이다 — 월별 보고는
  // 그 공고를 셈 밖으로 두고 낙찰방식을 추측하지 않는다(AGENTS 3). 코드는 체계와 함께 읽는다(AGENTS 2·6).
  awardMethod: codeReferenceSchema.nullable().optional(),
  // `include=replay`로 부를 때만 싣는다. 늘 실으면 이 key를 모르는 옛 web이 strict 응답 검증으로 장부를 통째로 거부한다.
  replay: auctionLedgerReplaySchema.optional(),
}).meta({ id: "AuctionLedgerRow" });

/** 한 번에 싣는 줄의 상한이다. 창이 12달이고 사업장이 50곳이어도 기관 하나의 공고 수로는 넘지 않는다. */
export const maxAuctionLedgerRows = 20_000;

/**
 * 장부 한 장이다. 지표의 근거를 함께 싣는다(AGENTS 7) — 창(개찰 KST 달), 계산 판, 산출 시각, 읽은 회차 요약 build와 학습 값 build.
 * `counts`는 줄 수를 결과 셋으로 나눈 것이라 셋의 합이 `rows`다. 비율을 셀 때 유찰과 판정 불가를 분모에서 빼려면 이 칸을 쓴다.
 */
export const auctionLedgerV1ResponseSchema = z.strictObject({
  asOf: instantTextSchema,
  calculationVersion: z.string().min(1).max(32),
  window: z.strictObject({ fromMonth: kstMonthTextSchema, throughMonth: kstMonthTextSchema }),
  basis: z.strictObject({
    /** 회차 요약 활성 build다. 활성 build가 없으면 null이고 줄도 없다. */
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    /** 학습 맞춤 값 활성 build다. 읽을 사업장이 없었거나 아직 계산한 적이 없으면 null이다. */
    learnedValueBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
    /**
     * 다시 계산한 값(`replay`)을 읽은 재생 성적 활성 build다. `include=replay`로 부를 때만 싣고, 아직 성적 build가 없으면 null이다(AGENTS 7).
     */
    replayBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable().optional(),
  }),
  /** 장부가 다룬 사업장이다. 원본 업체로 이어지지 않은 사업장은 줄이 없고 `linked`가 거짓이다 — 줄 없음을 미참여로 읽지 않게 한다. */
  businesses: z.array(z.strictObject({ businessId: positiveBigintTextSchema, linked: z.boolean() })).max(maxRegisteredBusinesses),
  counts: z.strictObject({
    rows: nonNegativeCountSchema,
    awarded: nonNegativeCountSchema,
    failed: nonNegativeCountSchema,
    undetermined: nonNegativeCountSchema,
  }),
  rows: z.array(auctionLedgerRowSchema).max(maxAuctionLedgerRows),
}).meta({ id: "AuctionLedgerV1Response" });

export type AuctionLedgerV1Response = z.output<typeof auctionLedgerV1ResponseSchema>;
export type AuctionLedgerRowWire = z.output<typeof auctionLedgerRowSchema>;
export type AuctionLedgerValueWire = z.output<typeof auctionLedgerValueSchema>;
export type AuctionLedgerBeforePassWire = z.output<typeof auctionLedgerBeforePassSchema>;
export type AuctionLedgerReplayWire = z.output<typeof auctionLedgerReplaySchema>;
