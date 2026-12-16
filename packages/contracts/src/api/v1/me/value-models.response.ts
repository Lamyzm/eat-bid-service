/**
 * @module 책임: 사업장 하나가 이 공고에서 보는 값 모델 목록 칸(이번 달 선정과 그 이유, 모델마다 이 공고 값과 최근 6개월 성적)의 공개 wire
 * 꼴을 소유한다(ADR 0124, #1004).
 *
 * 넣을 공고·공고 상세·확장이 opt-in(`include=value-models`)으로만 싣는다. 확장이 쓰는 `businessValueSchema`·값 칸의 `method`는 strict
 * enum이라 넓히면 배포된 옛 확장 zip이 응답을 거부하므로 그 칸은 그대로 두고 이 칸을 따로 둔다. 모델 id는 형식만 보는 불투명 문자열이다 —
 * 모델이 늘어도 옛 web·확장이 응답을 거부하지 않게 하려는 것이다(ADR 0114 결정 1).
 */
import { z } from "zod";

import { kstMonthTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { bidPositionSchema } from "../auctions/get-auction-bid-position.response";

/** 소문자·숫자 1~16자다. 이름과 설명은 화면 글 사전이 id로 찾는다. */
export const valueModelIdSchema = z.string().regex(/^[a-z0-9]{1,16}$/).meta({ id: "ValueModelId" });

/**
 * - `leader`: 최근 6개월 성적 1등(지난달 선정과 같거나, 운 구간보다 크게 앞서 바뀜)
 * - `kept`: 1·2등 차이가 운 구간 안이라 지난달 선정 유지
 * - `few-records`: 6개월 가운데 세 모델 성적이 다 있지 않은 달이 있어 전국 1등
 */
export const valueModelSelectionReasonSchema = z.enum(["leader", "kept", "few-records"]).meta({ id: "ValueModelSelectionReason" });

export const valueModelSelectionSchema = z.strictObject({
  modelId: valueModelIdSchema,
  reason: valueModelSelectionReasonSchema,
  windowFrom: kstMonthTextSchema,
  windowTo: kstMonthTextSchema,
  /** 선정 규칙의 판이다. 규칙 숫자가 바뀌면 이 판이 바뀐다. */
  ruleVersion: z.string().min(1).max(32),
  /** 선정에 쓴 업체 성적을 계산한 시각이다. 성적이 아직 없으면(이때는 늘 `few-records`) null이다. */
  scoreComputedAt: instantTextSchema.nullable(),
}).meta({ id: "ValueModelSelection" });

/**
 * 모델 하나의 줄이다. `value`는 이 공고에 그 모델이 낸 값이고, 못 내면 null이다(기억 문턱 미달, 아직 계산 전, 하한율 밖). `windowWins`는
 * 최근 6개월 그 사업장이 넣은 공고에 이 모델 값을 넣었다면 낙찰했을 건수이고, 한 달이라도 성적이 없으면 null이다.
 */
export const valueModelLineSchema = z.strictObject({
  modelId: valueModelIdSchema,
  value: bidPositionSchema.pick({ amount: true, baseRelativeRate: true }).nullable(),
  windowWins: nonNegativeCountSchema.nullable(),
}).meta({ id: "ValueModelLine" });

export const businessValueModelsSchema = z.strictObject({
  registeredBusinessId: positiveBigintTextSchema,
  selection: valueModelSelectionSchema,
  /** 창 6개월에 그 사업장이 넣은 하한 90% 공고 수다. 성적 표본이다. */
  windowAuctions: nonNegativeCountSchema,
  /** 모델 줄은 등록부 순서(K2·V6·B0)로 고정한다. 순위로 줄을 바꾸지 않는다. */
  models: z.array(valueModelLineSchema).max(8),
}).meta({ id: "BusinessValueModels" });

export type BusinessValueModelsWire = z.infer<typeof businessValueModelsSchema>;
