/**
 * @module 책임: 전국 개찰 예정 수(`getIntakeOpenings`) 공개 V1 응답 — 개찰 날(오늘 또는 14일 안 다음 개찰일), 공고지역 시도별 공고 수, 계보 —
 * schema를 소유한다(#1243). 홈 `오늘 전국 개찰` 칸이 이 수로 지도를 칠한다.
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { instantTextSchema } from "../../../atoms/instant";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { intakeTodayBySidoSchema } from "./today.response";

/** 오늘 개찰이 없을 때 다음 개찰일을 찾는 날 수다. 그 안에 없으면 `none`이다. */
export const intakeOpeningsLookaheadDays = 14;

/**
 * 계보다. `lineage`는 회차 요약의 활성 build이고 없으면 `none`이다. 그 build 뒤에 수집한 공고도 함께 센다(ADR 0140). `calculationVersion`은 개찰 예정 공고를 고르는 규칙(격리 제외, 취소 제외,
 * KST 날짜 경계)의 판이다(AGENTS 7).
 */
export const intakeOpeningsMetaSchema = z.strictObject({
  asOf: instantTextSchema,
  lineage: martBuildLineageSchema,
  calculationVersion: z.string().min(1).max(32),
}).meta({ id: "IntakeOpeningsMeta" });

/**
 * 개찰 예정 공고 수다. 개찰 시각은 eaT 공고 상세의 개찰 일시이고(개찰 전에도 있다), 회차 요약에서 공고마다 최신 개정본 한 줄로 센다.
 *
 * - `day`: 오늘(KST) 개찰 공고가 있으면 오늘, 없으면 `intakeOpeningsLookaheadDays`일 안의 가장 이른 개찰일이다. 화면은 오늘이 아니면 요일을
 *   붙인다(토요일이면 월요일). 그 안에도 없으면 `none`이다.
 * - `total`: 그 날 개찰 공고 수다. 이미 개찰한 공고도 센다 — 칸은 하루 전체의 수다.
 * - `bySido`: 시도는 eaT **공고지역**(학교 소재지) 체계이고 참가제한지역과 섞지 않는다(AGENTS 6). 오늘 수집의 시도별 건수와 같은 모양이라 지도
 *   도형 키(`shapeKeys`)를 함께 싣고, 공고지역을 번역하지 못한 공고는 `unknownRegionCount`다.
 * - 거르는 것: 격리된 회차(`quarantine_reason`, 다른 회차 요약 화면과 같다)와, 최신 개정본의 eaT 공고 상태 이름이 `공고취소`인 공고다. 상태를
 *   관측하지 못한 공고는 세고, `공고취소` 밖의 다른 취소 표기는 알지 못한다.
 */
export const intakeOpeningsV1ResponseSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("rows"),
    day: kstDateTextSchema,
    today: z.boolean(),
    total: nonNegativeCountSchema,
    bySido: intakeTodayBySidoSchema,
    meta: intakeOpeningsMetaSchema,
  }),
  z.strictObject({ kind: z.literal("none"), meta: intakeOpeningsMetaSchema }),
]).meta({ id: "IntakeOpeningsV1Response" });
export type IntakeOpeningsV1Response = z.infer<typeof intakeOpeningsV1ResponseSchema>;
