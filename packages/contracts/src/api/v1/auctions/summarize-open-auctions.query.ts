/** @module 책임: 열린 공고 요약 조회 query의 달력 창 atom과 목록 필터를 이어 받는 조합 계약을 소유한다. */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { canonicalMoneyAmountSchema } from "../../../atoms/decimal";
import { positiveBigintTextSchema } from "../../../atoms/identifier";
import {
  announcementChangeKindFilterSchema,
  closesHourSchema,
  eligibilityAreaFilterSchema,
  eligibilityScopeFilterSchema,
  eligibilityUnknownFilterSchema,
  itemsFilterSchema,
  itemUnknownFilterSchema,
  openAuctionFloorRateFilterSchema,
  openAuctionNarrowingRule,
  regionUnknownFilterSchema,
  openAuctionStateSchema,
  searchMatchSchema,
  searchTextSchema,
  sigunguFilterSchema,
} from "./list-open-auctions.query";

/**
 * 요약에 더할 것이다. `facets`는 칸마다 **그 칸의 거름만 빼고** 센 수다(넣을 공고 펼침판, #1246) — 칩·막대·단추를 누르면 목록이 그 수가 된다.
 * `area-with-sido`는 `facets`의 지역 칸마다 그 시도의 `전체` 코드까지 함께 켰을 때의 수(`countWithSido`)를 더한다(#1334). `item-reading`은
 * 목록의 같은 값과 같다. 목록이 읽어 낸 품목으로 거르면 요약과 칩 수도 같은 품목을 센다(ADR 0138). 한 값도 배열로 편다.
 */
export const OPEN_AUCTION_SUMMARY_INCLUDES = ["facets", "area-with-sido", "item-reading"] as const;
export const openAuctionSummaryIncludeSchema = z.preprocess(
  (value) => (value === undefined ? undefined : Array.isArray(value) ? value : [value]),
  z.array(z.enum(OPEN_AUCTION_SUMMARY_INCLUDES)).min(1).max(OPEN_AUCTION_SUMMARY_INCLUDES.length),
);

type OpenAuctionSummaryFacetQuery = { include?: readonly string[]; facetDay?: string; facetAreas?: readonly string[] };

/**
 * facet 입력(`facetDay`·`facetAreas`)과 `area-with-sido`는 `include=facets`와 함께만 뜻이 있다. 혼자 오면 무엇을 셌는지 응답이 말하지 못해
 * 400이다.
 */
function openAuctionSummaryFacetRule<Query extends OpenAuctionSummaryFacetQuery>(ctx: z.core.ParsePayload<Query>): void {
  const facets = ctx.value.include?.includes("facets") === true;
  if (ctx.value.include !== undefined && new Set(ctx.value.include).size !== ctx.value.include.length) {
    ctx.issues.push({ code: "custom", message: "include에 같은 값을 두 번 보낼 수 없습니다.", input: ctx.value, path: ["include"] });
  }
  if (ctx.value.include?.includes("area-with-sido") === true && !facets) {
    ctx.issues.push({ code: "custom", message: "area-with-sido는 include=facets와 함께 보냅니다.", input: ctx.value, path: ["include"] });
  }
  for (const key of ["facetDay", "facetAreas"] as const) {
    if (ctx.value[key] !== undefined && !facets) {
      ctx.issues.push({ code: "custom", message: "facet 입력은 include=facets와 함께 보냅니다.", input: ctx.value, path: [key] });
    }
  }
}

/**
 * 달력 창의 상한이다. 마감일 축이 2주를 기본으로 보는 이유는 사용자가 **나흘 이상 전에 낸 적이
 * 0%**이기 때문이고(n=849), 31일은 그보다 넉넉한 여유다. 창이 길어지면 응답의 `calendar` 배열만
 * 길어지고 스캔 비용은 그대로다 — 같은 집합을 날짜로 묶는 것뿐이다.
 */
export const MAX_CALENDAR_WINDOW_DAYS = 31;

/**
 * 요약은 **목록과 같은 필터 위에서** 센다. 필터가 갈리면 축 줄의 건수와 목록의 행이 서로 다른
 * 코호트를 말하게 되므로 같은 atom을 그대로 받는다.
 *
 * 다른 점은 둘이다. `cursor`와 `limit`이 없다 — 요약은 페이지가 아니라 전체를 센다. 그리고 달력 창
 * 양끝을 받는다.
 *
 * `closesOn`은 넣을 공고 펼침판(#1246)만 opt-in으로 보낸다. 보내면 `totalCount`·달력을 포함한 모든 수가 그 하루로 좁혀진다 — 하루를 고른
 * 상태에서 달력 전체를 보여야 하는 화면은 보내지 않고, 날 막대는 그 거름을 뺀 `facets.closingDays`로 그린다.
 */
export const openAuctionSummaryQuerySchema = z.strictObject({
  state: openAuctionStateSchema.default("open"),
  sido: positiveBigintTextSchema.optional(),
  sigungu: sigunguFilterSchema.optional(),
  // 목록이 받는 축이면 요약도 받는다. 빠지면 `지역 미상 포함`을 켰을 때 행과 문장·달력·배지 수가 다른 집합을 말한다.
  regionUnknown: regionUnknownFilterSchema.optional(),
  eligibilityArea: eligibilityAreaFilterSchema.optional(),
  items: itemsFilterSchema.optional(),
  // 목록이 받는 축이면 요약도 받는다. 빠지면 `품목 미상 포함`을 켰을 때 표의 행과 탭·달력·배지 수가
  // 서로 다른 집합을 말한다(2026-09-16 EAT-241에서 발견).
  itemUnknown: itemUnknownFilterSchema.optional(),
  // 검색도 목록이 받는 축이다. 요약이 안 받으면 검색 중에 탭·달력·배지가 검색 전 집합을 센다(EAT-247).
  q: searchTextSchema.optional(),
  baseAmountMin: canonicalMoneyAmountSchema.optional(),
  baseAmountMax: canonicalMoneyAmountSchema.optional(),
  calendarFrom: kstDateTextSchema,
  calendarTo: kstDateTextSchema,
  // 목록이 받는 넣을 공고 펼침판 거름(#1246)이면 요약도 받는다. 빠지면 그 거름을 켰을 때 표의 행과 수가 다른 집합을 말한다.
  floorRate: openAuctionFloorRateFilterSchema.optional(),
  changeKind: announcementChangeKindFilterSchema.optional(),
  closesOn: kstDateTextSchema.optional(),
  closesHour: closesHourSchema.optional(),
  announcedOn: kstDateTextSchema.optional(),
  eligibilityUnknown: eligibilityUnknownFilterSchema.optional(),
  // 목록과 같은 값이다. 전체 수·달력·배지·facet이 모두 계정이 값을 받는 지역 안에서만 센다.
  eligibilityScope: eligibilityScopeFilterSchema.optional(),
  qMatch: searchMatchSchema.optional(),
  include: openAuctionSummaryIncludeSchema.optional(),
  /** 시간별 마감 수(`facets.closingHours`)를 낼 KST 날이다. 빼면 고른 마감 날(`closesOn`), 그것도 없으면 오늘이다. */
  facetDay: kstDateTextSchema.optional(),
  /**
   * 고른 참가제한지역 코드들의 **서로 다른 공고 수**를 따로 셀 코드다(`facets.areaSetCount`). `최근 넣은` 칩처럼 코드 여럿을 한 번에 켤 때 그
   * 수를 지역별 수에서 더하면 지역이 여럿인 공고를 두 번 세므로 서버가 센다.
   */
  facetAreas: eligibilityAreaFilterSchema.optional(),
}).check(openAuctionNarrowingRule).check(openAuctionSummaryFacetRule);

export type OpenAuctionSummaryQuery = z.output<typeof openAuctionSummaryQuerySchema>;
