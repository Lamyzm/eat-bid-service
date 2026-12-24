/**
 * @module 책임: 최근 1년의 개찰일 목록(`listOpeningDays`) 공개 V1 응답 — 날마다의 공고 수, 낙찰이 나온 수, 시도별 수 — schema를 소유한다. 달력, 앞뒤
 * 날짜 화살표, `결과가 나온 가장 최근 개찰일`이 이 목록 하나를 쓴다(PDR-0040 결정 6).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { codeReferenceSchema } from "../../../values/code-reference";
import { openingDayMetaSchema } from "./get-opening-day.response";
import { maxOpeningDaySidos } from "./opening-day.resource";

/** 목록이 덮는 날 수다. 오늘(KST)이 마지막 날이다. */
export const openingDayListSpanDays = 366;

/** 공고지역 시도 하나의 공고 수다. 시도를 번역하지 못한 공고는 `sidoCodeValueId`가 null인 한 줄이다. 0건인 시도는 싣지 않는다. */
export const openingDayRegionCountSchema = z.strictObject({
  sidoCodeValueId: positiveBigintTextSchema.nullable(),
  count: nonNegativeCountSchema,
}).meta({ id: "OpeningDayRegionCount" });

/**
 * `days`는 이른 날부터이고 공고가 0건인 날은 없다. `total`과 `bySido`는 `getOpeningDay`의 `bySido` 합과 같은 규칙(예정 개찰일, 격리·취소 제외)으로
 * 센다. `awardedCount`는 그 가운데 명단 공개 시각이 지났고 eaT가 낙찰을 낸 공고 수다 — 하루 응답의 `awarded`와 같다.
 */
export const openingDaysV1ResponseSchema = z.strictObject({
  from: kstDateTextSchema,
  to: kstDateTextSchema,
  days: z.array(z.strictObject({
    day: kstDateTextSchema,
    total: nonNegativeCountSchema,
    awardedCount: nonNegativeCountSchema,
    bySido: z.array(openingDayRegionCountSchema).max(maxOpeningDaySidos),
  })).max(openingDayListSpanDays),
  regions: z.array(codeReferenceSchema).max(maxOpeningDaySidos),
  meta: openingDayMetaSchema,
}).meta({ id: "OpeningDaysV1Response" });
export type OpeningDaysV1Response = z.infer<typeof openingDaysV1ResponseSchema>;
