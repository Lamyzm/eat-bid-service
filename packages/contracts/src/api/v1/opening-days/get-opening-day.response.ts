/**
 * @module 책임: 개찰 하루(`getOpeningDay`) 공개 V1 응답 — 시도별 상태 건수, 그날 공고 줄과 넣은 값의 점, 지역 이름 사전과 계보 — schema를 소유한다
 * (ADR 0134 결정 3).
 */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import { instantTextSchema } from "../../../atoms/instant";
import { codeReferenceSchema } from "../../../values/code-reference";
import { martBuildLineageSchema } from "../../../values/mart-lineage";
import {
  floorGapPointsSchema,
  maxOpeningDayRegions,
  maxOpeningDaySidos,
  openingDayAuctionSchema,
  openingDaySidoCountsSchema,
} from "./opening-day.resource";

/** 하루에 실을 수 있는 공고 수다. 낙찰 공고만 4,037건인 날이 있었다. 넘으면 앞쪽만 잘라 성공시키지 않고 500으로 드러낸다. */
export const maxOpeningDayAuctions = 10_000;

/** 산출 시각, 읽은 회차 요약 build, 상태·건수·점 셈의 판이다(AGENTS 7). 개찰일 목록도 같은 칸을 쓴다. */
export const openingDayMetaSchema = z.strictObject({
  asOf: instantTextSchema,
  lineage: martBuildLineageSchema,
  calculationVersion: z.string().min(1).max(32),
}).meta({ id: "OpeningDayMeta" });

/**
 * 개찰 하루의 공유 사실이다. 누가 물어도 같은 값이라 계정 값(내가 넣은 값, eatbid 값)은 싣지 않는다 — 그것은 `getMyOpeningDay`가 낸다
 * (ADR 0129 결정 3).
 *
 * - `bySido`: 고른 시도와 상관없이 그날 전체를 센다. 단추의 수가 누를 때마다 바뀌지 않는다. 시도는 eaT **공고지역** 체계다(AGENTS 6). 모두 더하면
 *   홈의 전국 개찰 수(`getIntakeOpenings`의 `total`)와 같다.
 * - `auctions`: 개찰 예정 시각 순, 같은 시각이면 공고 id 순이다. 격리된 회차와 eaT 공고 상태가 `공고취소`인 공고는 뺀다.
 * - `submittedPoints`: 두 배열의 i번째 글이 `auctions[i]`의 점이다. `awarded`이고 `floorBaseRate`가 있는 공고에만 점이 있고 나머지는 빈 글이다.
 *   줄 안에 넣지 않고 따로 묶은 까닭은 크기다 — 가장 많은 날의 압축 크기가 약 9% 준다(ADR 0134 크기 표).
 * - `regions`: 줄과 `bySido`가 가리키는 코드의 이름이다. 줄마다 이름을 되풀이하지 않는다.
 * - 회차 요약 활성 build가 없으면 줄이 비고 `meta.lineage`의 칸이 null이다.
 *
 * 하루의 사실이 그대로면 304를 낸다. `meta.asOf`와 `meta.lineage`는 비교에서 빼므로 304 뒤에 화면이 들고 있는 두 값은 먼저 받은 때의 것이다.
 */
export const openingDayV1ResponseSchema = z.strictObject({
  day: kstDateTextSchema,
  sidoCodeValueId: positiveBigintTextSchema.nullable(),
  bySido: z.array(openingDaySidoCountsSchema).max(maxOpeningDaySidos),
  regions: z.array(codeReferenceSchema).max(maxOpeningDayRegions),
  auctions: z.array(openingDayAuctionSchema).max(maxOpeningDayAuctions),
  submittedPoints: z.strictObject({
    /** 하한 이상인 값이다. 하한과 같은 금액은 거리 0이다. */
    aboveFloor: z.array(floorGapPointsSchema).max(maxOpeningDayAuctions),
    belowFloor: z.array(floorGapPointsSchema).max(maxOpeningDayAuctions),
  }),
  meta: openingDayMetaSchema,
}).meta({ id: "OpeningDayV1Response" });
export type OpeningDayV1Response = z.infer<typeof openingDayV1ResponseSchema>;
