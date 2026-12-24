/**
 * @module 책임: 고른 사업장들의 공고마다 값 방식별 지난 값(공고 상세 `eatbid 추천 ▾` 겹쳐 보기)과 eatbid 추천 값(명단의 사업장별 eatbid 줄)을
 * 싣는 공개 응답과 그 근거를 소유한다(PDR-0036 결정 8·10, ADR 0129 결정 3).
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { baseRelativeBidRateWireSchema } from "../../../values/rate";
import { auctionLedgerReplaySchema } from "./auction-ledger.response";
import { valueModelIdSchema, valueModelSelectionReasonSchema } from "./value-models.response";

/**
 * 한 번에 물을 사업장 수다. 상세는 고른 사업장마다 그림에 점을 찍고 명단에 줄을 끼우므로 열 곳이면 한 화면에서 읽을 수 있는 수를 넘는다
 * (PDR-0036 되돌리기 조건). 칸 수가 사업장 × 공고 × 방식으로 늘어 응답 크기를 묶는 상한이기도 하다.
 */
export const maxMyAuctionModelValueBusinesses = 10;

/** 한 번에 물을 공고 수다. 상세의 이번 회차와 분석판 기간의 이 기관 지난 회차를 한 번에 물어도 넘지 않게 둔다(#1175와 같은 까닭). */
export const maxMyAuctionModelValueAuctions = 100;

/** 한 번에 물을 방식 수다. 값 모델 목록 칸(`include=value-models`)의 모델 줄 상한과 같다. */
export const maxMyAuctionModelValueModels = 8;

/**
 * 방식 하나가 공고 하나에 냈을 값이다.
 * - `value`: 그 방식의 값(기초금액 대비 %)과 표본 안 여부다. 표본 안은 그 달이 방식을 고르거나 학습할 때 본 달이라는 뜻이다(ADR 0128 결정 2).
 *   `won`은 그 값이었다면 낙찰인지(재생 성적의 재생 낙찰), `belowFloor`는 그 값이 실제 하한(예정가격 기준) 아래인지다 — `include=replay-outcome`을
 *   물은 요청에만 싣는다(#1241, 상세 `eatbid 값이었다면` 펼침). 재생 결과가 없는 방식(전국 규칙)의 `won`과 예정가격을 모르는 회차의
 *   `belowFloor`는 null이다 — 명단과 견주지 않은 값을 낙찰·하한미달로 추측하지 않는다(AGENTS 3).
 * - `not-offered`: 하한 90%가 아니거나 규칙이 값을 내지 않는 공고다. 기다려도 오지 않는다.
 * - `not-computed`: 값이 없다 — 재생 줄이 없는 회차(그 업체가 넣지 않은 회차, 기억 문턱 미달), 개찰 전, 참여 수를 셀 명단이 없음.
 *
 * 투찰에 쓸 값을 고르는 칸이 아니고 그림에 겹쳐 보는 재료다. 어느 방식을 쓰라는 글은 싣지 않는다(값 모델 장부 사장님 결정 1·4).
 */
export const myAuctionModelValueSchema = z.discriminatedUnion("state", [
  z.strictObject({
    modelId: valueModelIdSchema,
    state: z.literal("value"),
    rate: baseRelativeBidRateWireSchema,
    inSample: z.boolean(),
    won: z.boolean().nullable().optional(),
    belowFloor: z.boolean().nullable().optional(),
  }),
  z.strictObject({ modelId: valueModelIdSchema, state: z.literal("none"), reason: z.enum(["not-offered", "not-computed"]) }),
]).meta({ id: "MyAuctionModelValue" });

/**
 * 사업장 하나의 공고 하나다. `replay`는 명단의 eatbid 줄 값이다 — 그 개찰 달 선정 방식, 없으면 B0, 하한 90%가 아니면 드리지 않는 값이고
 * `getMyAuctionReplayValues`·장부 `include=replay`와 같은 schema·같은 값이다(ADR 0128 결정 3). 물러설 차례를 서버가 정하므로 화면이
 * `models`에서 다시 고르지 않는다. `models`는 응답 `modelIds` 순서다.
 */
export const myAuctionModelValueRowSchema = z.strictObject({
  auctionId: positiveBigintTextSchema,
  /** 개찰 시각의 KST 달이다. 이 달로 `selections`에서 그 회차의 선정 방식을 찾는다. 개찰 전이거나 회차 요약에 없으면 null이다. */
  openedMonth: kstMonthTextSchema.nullable(),
  replay: auctionLedgerReplaySchema,
  models: z.array(myAuctionModelValueSchema).max(maxMyAuctionModelValueModels),
}).meta({ id: "MyAuctionModelValueRow" });

/** 사업장 하나의 한 달 `이번 달 선정`이다. 그 달 앞 6달 성적만으로 정했으므로 그 달과 뒤 달의 결과가 끼지 않는다(ADR 0124). */
export const myAuctionModelSelectionSchema = z.strictObject({
  month: kstMonthTextSchema,
  modelId: valueModelIdSchema,
  reason: valueModelSelectionReasonSchema,
}).meta({ id: "MyAuctionModelSelection" });

export const myAuctionModelValueBusinessSchema = z.strictObject({
  businessId: positiveBigintTextSchema,
  /**
   * 원본 업체로 이어졌는지다. 거짓이면 재생 방식 값과 eatbid 추천 값이 없고(하한 90%가 아니면 `not-offered`, 나머지는 `not-computed`)
   * `selections`가 비어 있다 — 값 없음을 낙찰 실력으로 읽지 않게 한다. 업체를 보지 않는 전국 규칙 값은 그래도 싣는다.
   */
  linked: z.boolean(),
  /** 물은 회차의 개찰 달과 응답 산출 달(`asOf`)의 선정이다. 달 순서다. 산출 달 선정이 상세가 처음 켜 두는 방식이다(PDR-0036 결정 8). */
  selections: z.array(myAuctionModelSelectionSchema).max(maxMyAuctionModelValueAuctions + 1),
  /** 표본 수다 — 물은 공고 가운데 이 사업장의 재생 줄이 하나라도 있는 공고 수(AGENTS 7). */
  replayedAuctions: nonNegativeCountSchema,
  rows: z.array(myAuctionModelValueRowSchema).max(maxMyAuctionModelValueAuctions),
}).meta({ id: "MyAuctionModelValueBusiness" });

/**
 * 고른 사업장들의 공고마다 방식별 값이다. 계정마다 다른 값이라 공유 캐시인 회차 명단 응답에 싣지 않고 이 `/me` 응답으로만 낸다(ADR 0129 결정 3).
 * `businesses`는 물은 사업장 순서, 각 `rows`는 물은 공고 순서다(겹친 id는 한 번).
 *
 * 근거(AGENTS 7):
 * - `replayScope`: 재생 방식(K2·V6·B0)의 공고 줄은 재생 성적 build가 업체가 실제로 넣은 하한 90% 회차에만 쓴다(ADR 0128). 그 업체가 넣지 않은
 *   회차는 새로 계산하지 않고 `not-computed`다.
 * - 전국 규칙(`national`)은 업체를 보지 않는 운영 규칙이라 읽을 때 계산한다. 대역은 마감 1시간 전 참여 수로 고르고, 그 수는 명단에서 마감
 *   1시간 전까지 들어온 투찰을 센다 — 규칙 표가 대역을 정의한 수와 같고 그때 이미 관측할 수 있던 값이다(ADR 0027·0062).
 */
export const myAuctionModelValuesV1ResponseSchema = z.strictObject({
  asOf: instantTextSchema,
  calculationVersion: z.string().min(1).max(32),
  /**
   * 답한 방식이다. 값 모델 목록 칸의 순서(K2·V6·B0) 뒤에 전국 규칙(`national`)이고, 이 서버가 모르는 방식 id는 빠진다(ADR 0114 결정 1).
   * 이름과 설명은 화면 글 사전이 id로 찾는다.
   */
  modelIds: z.array(valueModelIdSchema).max(maxMyAuctionModelValueModels),
  basis: z.strictObject({
    /** 하한율·기초금액·개찰 시각을 읽은 회차 요약의 활성 build다. 그 build 뒤에 수집한 공고는 업무 사실에서 읽는다(ADR 0139). */
    roundSummaryBuildId: positiveBigintTextSchema.nullable(),
    /**
     * 재생 방식 값과 선정의 재료를 읽은 재생 성적 활성 build다. 하한 90% 회차가 없어도 선정을 내려고 읽는다. 산출 시각은 고른 사업장 업체들의
     * 성적 가운데 가장 늦은 계산 시각이다(사업장 여럿 장부와 같은 reader). 아직 없거나 이어진 사업장이 없으면 null이다.
     */
    replayBuild: z.strictObject({ buildId: positiveBigintTextSchema, computedAt: instantTextSchema }).nullable(),
    replayScope: z.literal("entered-rounds"),
    selectionRuleVersion: z.string().min(1).max(32),
    nationalRuleVersion: z.string().min(1).max(32),
  }),
  businesses: z.array(myAuctionModelValueBusinessSchema).max(maxMyAuctionModelValueBusinesses),
}).meta({ id: "MyAuctionModelValuesV1Response" });

export type MyAuctionModelValueWire = z.output<typeof myAuctionModelValueSchema>;
export type MyAuctionModelValueRowWire = z.output<typeof myAuctionModelValueRowSchema>;
export type MyAuctionModelValuesV1Response = z.output<typeof myAuctionModelValuesV1ResponseSchema>;
