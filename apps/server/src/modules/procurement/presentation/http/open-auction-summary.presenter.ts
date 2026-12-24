/** @module 책임: 열린 공고 요약 결과(reader query와 집계)를 공개 V1 응답으로 직렬화하는 순수 presenter다. */
import type { OpenAuctionFacets, OpenAuctionSummaryV1Response } from "@eatbid/contracts";

import { bidRateWire, codeReferenceWire, instantText } from "../../../../platform/http/wire";
import { itemReadBuildLineageWire } from "../../shared/item-reading/presentation/http/item-reading-wire";
import type { OpenAuctionFacetsRecord } from "../../application/open-auction-summary-reader";
import type { OpenAuctionSummaryResult } from "../../application/summarize-open-auctions";

/** facet 수는 reader가 칸마다 그 칸만 푼 집합으로 세어 왔다. 코드 참조를 wire로 옮길 뿐 수를 다시 세지 않는다(#1246). */
function facetsWire(facets: OpenAuctionFacetsRecord): OpenAuctionFacets {
  return {
    floorRates: facets.floorRates.map(({ floorRate, count }) => ({ floorRate, count })),
    floorRateUnobserved: facets.floorRateUnobserved,
    changeKinds: facets.changeKinds.map(({ changeKind, count }) => ({ changeKind, count })),
    announcedToday: facets.announcedToday,
    closingDays: facets.closingDays.map(({ day, count }) => ({ day, count })),
    closingUnobserved: facets.closingUnobserved,
    closingHours: { day: facets.closingHours.day, counts: [...facets.closingHours.counts] },
    eligibilitySidos: facets.eligibilitySidos.map((entry) => ({ sido: codeReferenceWire(entry.sido), shapeKeys: [...entry.shapeKeys], count: entry.count })),
    eligibilityAreas: facets.eligibilityAreas.map((entry) => ({
      area: codeReferenceWire(entry.area),
      count: entry.count,
      // 물은 요청에만 싣는다. 옛 화면이 받던 지역 칸과 같다(#1334).
      ...(entry.countWithSido === undefined ? {} : { countWithSido: entry.countWithSido }),
    })),
    eligibilityUnobserved: facets.eligibilityUnobserved,
    areaSetCount: facets.areaSetCount,
    items: facets.items.map(({ item, count }) => ({ item, count })),
    itemUnobserved: facets.itemUnobserved,
  };
}

export function toOpenAuctionSummaryResponse(result: OpenAuctionSummaryResult): OpenAuctionSummaryV1Response {
  const { query, summary } = result;
  return {
    totalCount: summary.totalCount,
    organizationCount: summary.organizationCount,
    // `진행중` 탭의 수는 싣지 않는다. 날짜 축을 받지 않는 요약이라 `totalCount`가 그 값이고, 같은 수를
    // 두 자리에 두면 언젠가 한쪽만 고쳐져 탭과 축 줄이 다른 말을 한다.
    tabs: {
      // 한 건도 게시일을 관측하지 못했으면 0이 아니라 null이다. 0은 "세었는데 오늘 뜬 것이 없다"이고
      // null은 "셀 수 없다"이며, 사용자가 할 일이 서로 다르다(AGENTS 3).
      openedToday: summary.announcedUnobservedCount === summary.totalCount && summary.totalCount > 0
        ? null
        : summary.openedTodayCount,
      closingToday: summary.closingTodayCount,
    },
    announcedUnobservedCount: summary.announcedUnobservedCount,
    floorShares: summary.floorShares.map((share) => ({
      rate: share.rate === null ? null : bidRateWire(share.rate),
      count: share.count,
    })),
    // 기둥 배지는 reader가 이미 "그 축 하나만 푼 집합"으로 세어 왔다. 여기서는 코드 참조를 wire로 옮길 뿐
    // 수를 다시 세거나 합치지 않는다.
    sidoCounts: summary.sidoCounts.map((entry) => ({ region: codeReferenceWire(entry), count: entry.count })),
    sigunguCounts: summary.sigunguCounts.map((entry) => ({ region: codeReferenceWire(entry), count: entry.count })),
    regionUnobservedCount: summary.regionUnobservedCount,
    itemCounts: summary.itemCounts.map((entry) => ({ item: entry.item, count: entry.count })),
    itemUnobservedCount: summary.itemUnobservedCount,
    calendar: summary.calendar.map((day) => ({
      date: day.date,
      count: day.count,
      releasedCount: day.releasedCount,
    })),
    latestObservedAt: summary.latestObservedAt === null ? null : instantText(summary.latestObservedAt),
    nextClosingDay: summary.nextClosingDay,
    // facet은 물은 요청에만 싣는다 — 옛 화면이 받던 응답과 같다.
    ...(summary.facets === undefined ? {} : { facets: facetsWire(summary.facets) }),
    meta: {
      // 기준 시각과 달력 창을 되돌려 실어야 이 수치들이 어느 코호트의 것인지 응답만으로 닫힌다.
      asOf: instantText(query.asOf),
      calendarFrom: query.calendarFrom,
      calendarTo: query.calendarTo,
      openAuctionSnapshotBuild: itemReadBuildLineageWire(summary.snapshotLineage),
    },
  };
}
