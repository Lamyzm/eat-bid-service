/**
 * @module 책임: 업체 상세·업체 찾기가 함께 쓰는 보는 범위(기간·낙찰 방식·하한율)와 업체 이름 검색어의 입력 schema를 소유한다.
 */
import { z } from "zod";

import { bidRateTextSchema } from "../../../atoms/decimal";
import { positiveBigintTextSchema } from "../../../atoms/identifier";

/**
 * 기간은 지난 12달·2년 둘이다. 업체 회차 mart가 개찰 최근 24달을 담으므로(ADR 0099 결정 1) 그 밖은 고르지 못한다. 창은 이번 KST 달을
 * 포함한 개찰 KST 달 단위다 — 학교 상세 기관 장부와 같은 식이다.
 */
export const FIRM_PERIODS = ["12m", "24m"] as const;
export const firmPeriodSchema = z.enum(FIRM_PERIODS).meta({ id: "FirmPeriod" });

/**
 * 낙찰 방식·하한율 축을 보내지 않았을 때 무엇을 보느냐다.
 *
 * - `most-entered`: 그 기간 이 업체가 가장 많이 넣은 (낙찰 방식, 하한율) 묶음으로 연다(06 §6.3 기본값). 서버가 정하고 응답 `scope`가 말한다.
 * - `all`: 거르지 않는다.
 *
 * 축을 하나라도 보내면 보낸 축만 건다 — 이 값은 쓰이지 않는다.
 */
export const FIRM_BUNDLE_DEFAULTS = ["most-entered", "all"] as const;
export const firmBundleDefaultSchema = z.enum(FIRM_BUNDLE_DEFAULTS).meta({ id: "FirmBundleDefault" });

/**
 * 보는 범위다. 낙찰 방식은 코드값 숫자 id, 하한율은 소수 셋째 자리이며 이름·라벨 문자열은 받지 않는다(AGENTS 2). 두 축은 AND다.
 * 하한율이 관측되지 않은 공고·낙찰 방식이 없는 공고는 그 축을 걸면 빠진다 — 모르는 것을 어느 칸에도 끼워 넣지 않는다(AGENTS 3).
 * 기간을 보내지 않으면 operation마다 기본을 정한다.
 */
export const firmScopeQuerySchema = z.strictObject({
  period: firmPeriodSchema.optional(),
  awardMethod: positiveBigintTextSchema.optional(),
  floorRate: bidRateTextSchema.optional(),
}).meta({ id: "FirmScopeQuery" });

export type FirmScopeQuery = z.output<typeof firmScopeQuerySchema>;

/**
 * 업체 이름 검색어다. 두 글자 아래는 거의 모든 업체에 걸려 찾는 길이 되지 못한다(06 §6.4 머리 검색과 같은 문턱). 이름의 부분일치일 뿐이고
 * 결과는 숫자 id로 간다(AGENTS 2). 사업자번호는 받지 않는다 — 번호에서 상호로 가는 길을 만들지 않는다(ADR 0099 결정 6).
 */
export const firmSearchTextSchema = z.string().trim().min(2).max(64);
