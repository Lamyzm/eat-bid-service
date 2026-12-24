import { describe, expect, test } from "bun:test";
import { AUCTION_ITEM_ATOMS } from "../../../values/auction-item";
import { openAuctionItemCountSchema, openAuctionRegionCountSchema, openAuctionSummaryV1ResponseSchema } from "./summarize-open-auctions.response";
import { openAuctionSummaryQuerySchema } from "./summarize-open-auctions.query";

const region = { codeValueId: "41", code: "48", scheme: "eat:auction-location-sido", label: "경상남도" };

const response = {
  totalCount: 3,
  organizationCount: 2,
  tabs: { openedToday: null, closingToday: 1 },
  announcedUnobservedCount: 3,
  floorShares: [{ rate: { value: "90.000", unit: "percentage-points" }, count: 3 }],
  sidoCounts: [{ region, count: 3 }],
  sigunguCounts: [],
  regionUnobservedCount: 0,
  itemCounts: AUCTION_ITEM_ATOMS.map((item) => ({ item, count: item === "육류" ? 2 : 0 })),
  itemUnobservedCount: 1,
  calendar: [{ date: "2026-09-16", count: 1, releasedCount: 2 }],
  latestObservedAt: "2026-09-16T00:30:00Z",
  nextClosingDay: { date: "2026-09-16", count: 1 },
  meta: {
    asOf: "2026-09-16T01:00:00Z",
    calendarFrom: "2026-09-16",
    calendarTo: "2026-09-16",
    openAuctionSnapshotBuild: {
      buildId: "601",
      sourceReleaseId: "0f5f5d3c-6a1b-4f2e-9c8d-1a2b3c4d5e6f",
      calcVersion: "mart-r2",
      computedAt: "2026-09-16T00:10:00Z",
      coverage: "partial",
      regionScheme: "eat:auction-location-sigungu",
    },
  },
};

describe("열린 공고 요약 응답 계약의 조건 기둥 배지", () => {
  test("시도·시군구·품목 배지가 더해진 응답을 받아들이고 라벨 없는 지역도 항목으로 남긴다", () => {
    expect(openAuctionSummaryV1ResponseSchema.parse(response)).toEqual(response);
    expect(openAuctionRegionCountSchema.parse({ region: { ...region, label: null }, count: 0 }).region.label).toBeNull();
  });

  test("품목 배지는 여덟 원자 전부여야 하고 어휘 밖 조각이나 묶음은 거부한다", () => {
    // 항목이 빠지면 화면이 "오늘 없다"와 "어휘에 없다"를 가르지 못한다.
    expect(openAuctionSummaryV1ResponseSchema.safeParse({ ...response, itemCounts: response.itemCounts.slice(1) }).success).toBe(false);
    // `축산`은 육류+가금류 묶음이라 어휘에 없다. 묶음을 받는 순간 그 정의를 우리가 소유한다.
    expect(openAuctionItemCountSchema.safeParse({ item: "축산", count: 1 }).success).toBe(false);
    expect(openAuctionItemCountSchema.safeParse({ item: "육류", count: -1 }).success).toBe(false);
  });
});

describe("열린 공고 요약의 facet 수(#1246)", () => {
  const area = { codeValueId: "7001", code: "15653", scheme: "eat:eligibility-area", label: "김해시" };
  const whole = { codeValueId: "7000", code: "15000", scheme: "eat:eligibility-area", label: "경남 전체" };
  const facets = {
    floorRates: [{ floorRate: "90", count: 5 }, { floorRate: "88", count: 3 }],
    floorRateUnobserved: 1,
    changeKinds: [{ changeKind: "rebid", count: 2 }, { changeKind: "amended", count: 0 }],
    announcedToday: 4,
    closingDays: [{ day: "2026-12-24", count: 6 }],
    closingUnobserved: 0,
    closingHours: { day: "2026-12-24", counts: Array.from({ length: 24 }, (_, hour) => (hour === 10 ? 6 : 0)) },
    eligibilitySidos: [{ sido: whole, shapeKeys: ["gyeongnam"], count: 4 }],
    eligibilityAreas: [{ area, count: 3 }, { area: whole, count: 2 }],
    eligibilityUnobserved: 1,
    areaSetCount: 4,
    items: AUCTION_ITEM_ATOMS.map((item) => ({ item, count: item === "육류" ? 3 : 0 })),
    itemUnobserved: 2,
  };

  test("facets는 opt-in이고 칸마다 자리가 고정이다", () => {
    expect(openAuctionSummaryV1ResponseSchema.parse({ ...response, facets })).toEqual({ ...response, facets });
    expect(openAuctionSummaryV1ResponseSchema.safeParse({ ...response, facets: { ...facets, floorRates: facets.floorRates.slice(1) } }).success).toBe(false);
    expect(openAuctionSummaryV1ResponseSchema.safeParse({
      ...response,
      facets: { ...facets, closingHours: { day: "2026-12-24", counts: facets.closingHours.counts.slice(1) } },
    }).success).toBe(false);
  });

  test("시군구에 시도 전체를 더한 수는 지역 칸 안에 실리고 안 실어도 받는다(#1334)", () => {
    const withSido = { ...facets, eligibilityAreas: [{ area, count: 3, countWithSido: 4 }, { area: whole, count: 2, countWithSido: 2 }] };
    expect(openAuctionSummaryV1ResponseSchema.parse({ ...response, facets: withSido })).toEqual({ ...response, facets: withSido });
    expect(openAuctionSummaryV1ResponseSchema.safeParse({
      ...response,
      facets: { ...facets, eligibilityAreas: [{ area, count: 3, countWithSido: null }] },
    }).success).toBe(false);
  });

  test("시도 전체를 더한 수는 include=facets와 함께만 묻고 같은 값을 두 번 보내면 거부한다(#1334)", () => {
    const base = { calendarFrom: "2026-12-23", calendarTo: "2026-12-30" };
    expect(openAuctionSummaryQuerySchema.parse({ ...base, include: ["facets", "area-with-sido"] }).include).toEqual(["facets", "area-with-sido"]);
    const orphan = openAuctionSummaryQuerySchema.safeParse({ ...base, include: "area-with-sido" });
    expect(orphan.error?.issues.map((issue) => issue.path.join("."))).toEqual(["include"]);
    const twice = openAuctionSummaryQuerySchema.safeParse({ ...base, include: ["facets", "facets"] });
    expect(twice.error?.issues.map((issue) => issue.path.join("."))).toEqual(["include"]);
  });

  test("facet 입력은 include=facets와 함께만 받고 새 거름은 목록과 같은 짝 규칙이다", () => {
    const base = { calendarFrom: "2026-12-23", calendarTo: "2026-12-30" };
    expect(openAuctionSummaryQuerySchema.parse({ ...base, include: "facets", facetDay: "2026-12-24", facetAreas: ["7001", "7000"] }))
      .toMatchObject({ include: ["facets"], facetAreas: ["7001", "7000"] });
    const orphan = openAuctionSummaryQuerySchema.safeParse({ ...base, facetAreas: "7001" });
    expect(orphan.error?.issues.map((issue) => issue.path.join("."))).toEqual(["facetAreas"]);
    expect(openAuctionSummaryQuerySchema.safeParse({ ...base, closesHour: "9" }).success).toBe(false);
    expect(openAuctionSummaryQuerySchema.parse({ ...base, closesOn: "2026-12-24", closesHour: "9", floorRate: "90" }))
      .toMatchObject({ closesHour: 9, floorRate: "90" });
  });
});

