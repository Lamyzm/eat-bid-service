/**
 * @module 책임: 개찰 하루(`getOpeningDay`) 공개 V1 응답 — 그날 공고 줄, 공고지역 시도별 공고 수, 지역 이름 사전과 계보 — schema를 소유한다
 * (ADR 0134 결정 3).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { codeReferenceSchema } from "../../../values/code-reference";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import { intakeTodayBySidoSchema } from "../intake/today.response";
import { openingDayAuctionSchema } from "./opening-day.resource";

/** 하루에 실을 수 있는 공고 수다. 가장 많은 날이 4,037건이었다. 넘으면 앞쪽만 잘라 성공시키지 않고 500으로 드러낸다. */
export const maxOpeningDayAuctions = 10_000;

/**
 * 개찰 하루의 공유 사실이다. 누가 물어도 같은 값이라 계정 값(내가 넣은 값, eatbid 값)은 싣지 않는다 — 그것은 `getMyOpeningDay`가 낸다
 * (ADR 0129 결정 3).
 *
 * - `auctions`: 개찰 예정 시각 순, 같은 시각이면 공고 id 순이다. 격리된 회차와 원천 상태가 `공고취소`인 공고는 뺀다(오늘 전국 개찰 수와 같은
 *   규칙).
 * - `bySido`: 고른 시도와 상관없이 그날 전체를 센다. 단추의 수가 누를 때마다 바뀌지 않는다. 시도는 eaT **공고지역** 체계다(AGENTS 6).
 * - `regions`: 줄의 `sidoCodeValueId`·`sigunguCodeValueId`가 가리키는 코드 이름이다. 줄마다 이름을 되풀이하지 않는다.
 * - 회차 요약 활성 build가 없으면 줄이 비고 `meta.lineage`의 칸이 null이다.
 *
 * 하루의 사실이 그대로면 304를 낸다. `meta.asOf`와 `meta.lineage`는 비교에서 빼므로 304 뒤에 화면이 들고 있는 두 값은 먼저 받은 때의 것이다.
 */
export const openingDayV1ResponseSchema = z.strictObject({
  day: kstDateTextSchema,
  sidoCodeValueId: positiveBigintTextSchema.nullable(),
  bySido: intakeTodayBySidoSchema,
  regions: z.array(codeReferenceSchema).max(1_024),
  auctions: z.array(openingDayAuctionSchema).max(maxOpeningDayAuctions),
  meta: z.strictObject({
    asOf: instantTextSchema,
    lineage: martBuildLineageSchema,
    calculationVersion: z.string().min(1).max(32),
  }),
}).meta({ id: "OpeningDayV1Response" });
export type OpeningDayV1Response = z.infer<typeof openingDayV1ResponseSchema>;
