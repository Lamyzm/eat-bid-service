/** @module 책임: 열린 공고 요약 조회의 공개 V1 응답 봉투와 화면이 세는 자리를 담는 계약을 소유한다. */
import { z } from "zod";

import { kstDateTextSchema } from "../../../atoms/calendar";
import { nonNegativeCountSchema } from "../../../atoms/count";
import { instantTextSchema } from "../../../atoms/instant";
import { AUCTION_ITEM_ATOMS, auctionItemAtomSchema } from "../../../values/auction-item";
import { codeReferenceSchema } from "../../../values/code-reference";
import { itemReadBuildLineageSchema } from "../../../values/item-reading";
import { bidRateWireSchema } from "../../../values/rate";
import { eligibilityAreaSchema, maxEligibilityAreaSelection } from "../../../values/eligibility-area";
import { sidoShapeKeySchema } from "../analysis/areas/area-national.response";
import { announcementChangeKindFilterSchema, openAuctionFloorRateFilterSchema } from "./list-open-auctions.query";

/**
 * 탭 둘이 세는 수다. **`진행중` 탭의 수는 여기 없고 `totalCount`가 그 값이다** — 이 요약은 날짜 축을
 * 받지 않으므로 조건을 만족하는 열린 공고 전체가 곧 진행중이다. 같은 수를 두 자리에 실으면 언젠가
 * 한쪽만 고쳐져 탭과 축 줄이 다른 말을 한다.
 *
 * 둘은 서로 겹칠 수 있고(오늘 게시돼 오늘 마감하는 공고) 둘 다 `totalCount`의 부분집합이라 합이
 * 전체가 되지 않는다. 합으로 쓰려는 화면이 없도록 이름을 다르게 둔다.
 *
 * **`openedToday`는 null일 수 있다.** 게시일은 목록 행에 없고 상세 revision에서만 오므로 아직 한 건도
 * 관측하지 못한 build가 있다. 그때 0을 실으면 화면이 "오늘 새로 뜬 공고가 없다"고 말하지만 사실은
 * 세지 못한 것이다. 둘은 사용자가 할 일이 서로 다르다(AGENTS 3).
 */
export const openAuctionTabCountsSchema = z.strictObject({
  openedToday: nonNegativeCountSchema.nullable(),
  closingToday: nonNegativeCountSchema,
}).meta({ id: "OpenAuctionTabCounts" });

/**
 * 마감일 달력의 칸 하나다.
 *
 * `count`는 지금 걸린 조건의 수이고 `releasedCount`는 **지역 축만 남기고 품목·금액을 푼 수**다. 둘을
 * 함께 실어야 화면이 `2건 · 7건 중`이라고 말할 수 있다. 전부 푼 수(전국)를 싣지 않는 이유는 이 화면이
 * 답하지 않는 질문이기 때문이다.
 */
export const openAuctionCalendarDaySchema = z.strictObject({
  date: kstDateTextSchema,
  count: nonNegativeCountSchema,
  releasedCount: nonNegativeCountSchema,
}).meta({ id: "OpenAuctionCalendarDay" });

/**
 * 결과 집합의 하한율 구성이다. **언제나 배열이며 값이 하나여도 길이 1이다.**
 *
 * 하한율이 다르면 그날 하한이 다른 자리에 서서 겹치지 않는 판이므로(ADR 0034) 한 목록에 섞여 있다는
 * 사실 자체가 화면이 말해야 하는 것이다. 값이 하나면 화면이 조건 줄에 한 번 적고, 섞이면 드문 쪽만
 * 행에 표시한다. 관측되지 않은 행은 `rate`가 null인 항목으로 함께 센다.
 */
export const openAuctionFloorShareSchema = z.strictObject({
  rate: bidRateWireSchema.nullable(),
  count: nonNegativeCountSchema,
}).meta({ id: "OpenAuctionFloorShare" });

/**
 * 지역 축을 푼 집합에서 센 지역 하나의 건수다. `region`은 공고지역 체계의 코드 참조이고 라벨은 관측이
 * 없으면 null이다 — 이름이 없다고 항목을 빼면 그 지역의 공고가 조건 기둥에서 사라진다(AGENTS 3).
 * 참가제한지역과는 다른 축이다(AGENTS 6).
 */
export const openAuctionRegionCountSchema = z.strictObject({
  region: codeReferenceSchema,
  count: nonNegativeCountSchema,
}).meta({ id: "OpenAuctionRegionCount" });

/** 품목 축을 푼 집합에서 원자 하나가 라벨에 들어 있는 행 수다. 한 행이 여러 원자를 가지므로 합은 전체보다 클 수 있다. */
export const openAuctionItemCountSchema = z.strictObject({
  item: auctionItemAtomSchema,
  count: nonNegativeCountSchema,
}).meta({ id: "OpenAuctionItemCount" });

/** 마감이 있는 가장 이른 날과 그날 건수다. 0건인 날 화면이 "다음에 갈 곳"으로 쓴다. */
export const openAuctionDayMarkSchema = z.strictObject({
  date: kstDateTextSchema,
  count: nonNegativeCountSchema,
}).meta({ id: "OpenAuctionDayMark" });

/** 마감 날 막대(`facets.closingDays`)에 싣는 날의 상한이다. 이른 날부터 이만큼만 싣는다 — 잘못 들어온 먼 마감일이 응답을 깨지 않게 한다. */
export const MAX_FACET_CLOSING_DAYS = 62;

/**
 * 칸마다 **그 칸의 거름만 빼고** 센 수다(`include=facets`, 넣을 공고 펼침판 #1246). 칩·막대·단추를 누르면 목록 수가 그 수가 된다. 지역 미관측·품목
 * 미관측처럼 고를 수 없는 갈래는 따로 센다.
 *
 * - `floorRates`: 하한율 거름(`floorRate`)을 뺀 수. 그 하한율을 고르면 하한율 미관측 공고도 남으므로 그 수가 함께 들어 있고, `floorRateUnobserved`가
 *   그중 미관측 수다.
 * - `changeKinds`·`announcedToday`: 게시 종류 거름·오늘 올라온 거름(`announcedOn`=오늘)을 뺀 수. 게시 종류·게시일 미관측은 어느 칸에도 들지 않는다.
 * - `closingDays`: 마감 날·시 거름을 뺀 날짜별 수(공고가 있는 날만, 이른 날부터 `MAX_FACET_CLOSING_DAYS`일까지). 마감 미관측은 날짜 거름에 걸리지
 *   않아 `closingUnobserved`로 따로 센다. `closingHours`는 `day`(`facetDay`, 없으면 `closesOn`, 그것도 없으면 오늘)의 0~23시 수이고 마감 날·시
 *   거름을 뺀다.
 * - `eligibilitySidos`·`eligibilityAreas`: 참가제한지역 거름을 뺀 **서로 다른 공고 수**다. 한 공고가 지역 여럿에 열릴 수 있어 칸끼리 더하면 안 된다.
 *   시도는 그 시도 안 코드 어느 것에든 열린 공고를 한 번 센다(같은 체계의 시도 `전체` 코드로 돌려주고 도형 키를 싣는다). 지역 칸의 수는 그 코드에
 *   열린 공고이고, `eligibilityUnknown=exclude`를 함께 보낸 목록의 수와 같다 — 보내지 않은 목록은 `eligibilityUnobserved`가 더해진다.
 *   서버는 코드를 넓히지 않으므로(ADR 0048 결정 2) 시도 칩을 누른 목록이 그 수가 되려면 화면이 그 시도 접두사(코드 앞 두 자리)의 코드를
 *   `eligibilityAreas`에서 모두 골라 `eligibilityArea`로 보내야 한다. `전체` 코드 하나만 보내면 그 코드로 열린 공고만 남는다. 체계에 시도 `전체`
 *   코드가 없는 접두사는 시도 칸에 나오지 않는다.
 * - `eligibilityAreas[].countWithSido`: `include=area-with-sido`를 함께 보냈을 때만 싣는다(#1334). 그 지역 코드나 **같은 시도의 `전체` 코드**에
 *   열린 서로 다른 공고 수다. 화면은 시군구를 고를 때 그 시도의 `전체`를 함께 켜므로(ADR 0048 결정 2) 누른 뒤의 목록 수가 이 수다 —
 *   `eligibilityArea`를 두 번 적어 두 코드를 보내고 `eligibilityUnknown=exclude`를 더한 목록과 같다. `전체` 코드 자신과 `전체` 코드가 없는 시도의
 *   지역은 `count`와 같다. 그 지역 **하나만** 골랐을 때의 수라 지역 둘의 수를 더하면 안 된다(여럿이면 `facetAreas`).
 *   그 코드로 열린 공고가 없는 지역은 칸 자체가 없다. 이때 누른 뒤의 수는 0이 아니라 그 시도 `전체` 칸의 `count`이고, 그 칸도 없으면 0이다.
 * - `areaSetCount`: `facetAreas` 코드들 가운데 어느 것에든 열린 서로 다른 공고 수다(그 코드들을 한꺼번에 켠 목록의 수, 미관측 규칙은 위와 같다).
 *   `facetAreas`를 보내지 않았으면 null이다.
 * - `items`: 품목 거름을 뺀 원자별 수(여덟 자리, 한 공고가 원자 여럿에 셈), `itemUnobserved`는 원자가 없는 공고 수다.
 */
export const openAuctionFacetsSchema = z.strictObject({
  floorRates: z.array(z.strictObject({ floorRate: openAuctionFloorRateFilterSchema, count: nonNegativeCountSchema })).length(2),
  floorRateUnobserved: nonNegativeCountSchema,
  changeKinds: z.array(z.strictObject({ changeKind: announcementChangeKindFilterSchema, count: nonNegativeCountSchema })).length(2),
  announcedToday: nonNegativeCountSchema,
  closingDays: z.array(z.strictObject({ day: kstDateTextSchema, count: nonNegativeCountSchema })).max(MAX_FACET_CLOSING_DAYS),
  closingUnobserved: nonNegativeCountSchema,
  closingHours: z.strictObject({ day: kstDateTextSchema, counts: z.array(nonNegativeCountSchema).length(24) }),
  eligibilitySidos: z.array(z.strictObject({
    sido: eligibilityAreaSchema,
    shapeKeys: z.array(sidoShapeKeySchema).max(4),
    count: nonNegativeCountSchema,
  })).max(32),
  eligibilityAreas: z.array(z.strictObject({
    area: eligibilityAreaSchema,
    count: nonNegativeCountSchema,
    countWithSido: nonNegativeCountSchema.optional(),
  })).max(maxEligibilityAreaSelection),
  eligibilityUnobserved: nonNegativeCountSchema,
  areaSetCount: nonNegativeCountSchema.nullable(),
  items: z.array(openAuctionItemCountSchema).length(AUCTION_ITEM_ATOMS.length),
  itemUnobserved: nonNegativeCountSchema,
}).meta({ id: "OpenAuctionFacets" });

export const openAuctionSummaryV1ResponseSchema = z.strictObject({
  // cursor와 무관하게 필터를 만족하는 전체 행 수다. 목록은 `limit`으로 끊기지만 이 수는 안 끊긴다.
  totalCount: nonNegativeCountSchema,
  // 표 머리의 `기관 N곳`이다. 한 기관이 품목별로 여러 건을 내므로 행 수와 다르다.
  organizationCount: nonNegativeCountSchema,
  tabs: openAuctionTabCountsSchema,
  /**
   * 조건을 만족하는 행 가운데 게시일을 관측하지 못한 수다. `오늘 열린`이 부분만 센 수라는 사실을
   * 화면이 이 값 하나로 말한다. `totalCount`와 같으면 아예 셀 수 없어 `tabs.openedToday`가 null이다.
   */
  announcedUnobservedCount: nonNegativeCountSchema,
  floorShares: z.array(openAuctionFloorShareSchema).max(64),
  /**
   * 조건 기둥의 건수 배지다. 넷 다 **지금 조건에서 그 축 하나만 푼 집합**을 센다 — 시도·시군구·지역 미상은
   * 품목·금액·제한지역을 유지한 채 지역 축을 풀고, 품목·품목 미상은 지역·금액·제한지역을 유지한 채 품목
   * 축을 푼다. "누르면 몇 건이 되나"를 말하는 수라 다른 축까지 함께 풀면 그 약속이 깨진다(EAT-241).
   */
  sidoCounts: z.array(openAuctionRegionCountSchema).max(64),
  /**
   * `sido`가 걸린 요청에서만 그 시도 안의 시군구다. 활성 build에서 관측된 짝만 서므로 0건인 시군구는
   * 없고, `sido` 없이는 빈 배열이다 — 전국 시군구 235개를 기둥에 세우는 화면은 없다.
   */
  sigunguCounts: z.array(openAuctionRegionCountSchema).max(256),
  /** 지역 축을 푼 집합에서 공고지역 시도를 관측하지 못한 행 수다. 기둥의 `지역 미상` 항목이다. */
  regionUnobservedCount: nonNegativeCountSchema,
  /**
   * 원자 여덟 전부를 어휘 순서로 싣고 0도 싣는다. 0인 항목이 사라지면 사용자가 그 품목이 오늘 없는지
   * 어휘에 없는지 알 수 없다.
   */
  itemCounts: z.array(openAuctionItemCountSchema).length(AUCTION_ITEM_ATOMS.length),
  /** 품목 축을 푼 집합에서 라벨을 관측하지 못한 행 수다. 기둥의 `품목 미상` 항목이다. */
  itemUnobservedCount: nonNegativeCountSchema,
  // 요청한 달력 창의 날짜만 싣는다. 창 밖 마감은 `totalCount`에는 들어가도 여기 없다.
  calendar: z.array(openAuctionCalendarDaySchema).max(31),
  /**
   * 이 결과를 만든 관측 중 가장 최근 시각이다. 참여 수가 언제 것인지를 화면이 이 값 하나로 말한다.
   * 한 build는 한 번의 훑기라 행마다 크게 벌어지지 않는다(2026-09-13 실측: 서로 다른 시각 2개).
   * 결과가 0건이면 null이다 — 관측이 없으므로 "지금"이라고 말할 수 없다.
   */
  latestObservedAt: instantTextSchema.nullable(),
  // 0건인 날 화면의 재료다. 앞으로 마감이 하나도 없으면 null이며 그것은 오류가 아니다.
  nextClosingDay: openAuctionDayMarkSchema.nullable(),
  /** `include=facets`를 보낸 요청에만 싣는다. */
  facets: openAuctionFacetsSchema.optional(),
  meta: z.strictObject({
    // "열림"은 `closesAt > asOf` 판정이라 어느 시각 기준인지를 응답이 말해야 같은 수가 다시 나온다.
    asOf: instantTextSchema,
    calendarFrom: kstDateTextSchema,
    calendarTo: kstDateTextSchema,
    openAuctionSnapshotBuild: itemReadBuildLineageSchema,
  }),
}).meta({ id: "EatbidApiV1OpenAuctionSummary" });

export type OpenAuctionSummaryV1Response = z.infer<typeof openAuctionSummaryV1ResponseSchema>;
export type OpenAuctionTabCounts = z.infer<typeof openAuctionTabCountsSchema>;
export type OpenAuctionCalendarDay = z.infer<typeof openAuctionCalendarDaySchema>;
export type OpenAuctionFloorShare = z.infer<typeof openAuctionFloorShareSchema>;
export type OpenAuctionRegionCount = z.infer<typeof openAuctionRegionCountSchema>;
export type OpenAuctionItemCount = z.infer<typeof openAuctionItemCountSchema>;
export type OpenAuctionFacets = z.infer<typeof openAuctionFacetsSchema>;
