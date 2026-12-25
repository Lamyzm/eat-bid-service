/** 넣을 공고 시험의 공개 목록과 요약 응답이다. 수는 모두 원천 공고에서 센다. */
import {
  openAuctionListV1ResponseSchema,
  openAuctionSummaryV1ResponseSchema,
  type OpenAuctionListQuery,
  type OpenAuctionSummaryQuery
} from '@eatbid/contracts/api/v1/auctions';
import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';

import { instantSecondsIso, kstDateOf, lineage } from '../open-auction-rows';
import { WORK_SIDOS } from './areas';
import { matches, without } from './filter';
import type { WorkNotice } from './notices';

export function noticeListResponse(all: readonly WorkNotice[], query: OpenAuctionListQuery) {
  const found = all.filter((notice) => matches(notice, query));
  const start =
    query.cursor === undefined
      ? 0
      : found.findIndex(({ wire }) => wire.auctionAttemptId === query.cursor) + 1;
  const page = found.slice(start, start + query.limit);
  const unobserved = found.filter(({ wire }) => wire.eligibilityAreas === null).length;
  const areas = query.eligibilityArea ?? null;
  return openAuctionListV1ResponseSchema.parse({
    auctions: page.map(({ wire: { opensAt, externalBidId, ...wire } }) => ({
      ...wire,
      ...(query.include?.includes('opens-at') ? { opensAt } : {}),
      ...(query.include?.includes('external-bid-id') ? { externalBidId } : {})
    })),
    nextCursor:
      start + page.length < found.length ? (page.at(-1)?.wire.auctionAttemptId ?? null) : null,
    meta: {
      sampleCount: found.length,
      asOf: instantSecondsIso(Date.now()),
      sido: null,
      sigungu: null,
      eligibilityArea: areas,
      eligibilityMatchedCount: areas === null ? null : found.length - unobserved,
      eligibilityUnobservedCount: areas === null ? null : unobserved,
      items: query.items ?? null,
      itemUnknown: query.itemUnknown ?? null,
      regionUnknown: null,
      q: query.q ?? null,
      bidState: null,
      closesWithinHours: null,
      closesOn: query.closesOn ?? null,
      announcedOn: query.announcedOn ?? null,
      baseAmountMin: null,
      baseAmountMax: null,
      floorRate: query.floorRate,
      changeKind: query.changeKind,
      closesHour: query.closesHour,
      eligibilityUnknown: query.eligibilityUnknown,
      qMatch: query.qMatch,
      openAuctionSnapshotBuild: lineage('open-auctions-v2', null),
      orgRoundSummaryBuild: lineage('org-rounds-v1', null)
    }
  });
}

const countBy = <Key>(keys: readonly Key[]): ReadonlyMap<Key, number> => {
  const counts = new Map<Key, number>();
  for (const key of keys) counts.set(key, (counts.get(key) ?? 0) + 1);
  return counts;
};

const itemCounts = (notices: readonly WorkNotice[]) =>
  AUCTION_ITEM_ATOMS.map((item) => ({
    item,
    count: notices.filter(({ items }) => items.includes(item)).length
  }));

function facetsOf(all: readonly WorkNotice[], query: OpenAuctionSummaryQuery, today: string) {
  const byArea = without(all, query, 'area');
  const byItem = without(all, query, 'item');
  const byDay = without(all, query, 'day');
  const byFloor = without(all, query, 'floor');
  const byKind = without(all, query, 'kind');
  const facetDay = query.facetDay ?? query.closesOn ?? today;
  const hours = countBy(
    byDay.filter(({ closesOn }) => closesOn === facetDay).map(({ closesHour }) => closesHour)
  );
  const withArea = (ids: readonly string[]) =>
    byArea.filter(({ wire }) =>
      wire.eligibilityAreas?.some(({ codeValueId }) => ids.includes(codeValueId))
    ).length;
  const areaUnobserved = byArea.filter(({ wire }) => wire.eligibilityAreas === null).length;
  const areas = WORK_SIDOS.flatMap(({ whole, sigungus }) =>
    [whole, ...sigungus.map(({ area }) => area)].map((area) => ({ area, whole }))
  );
  const areaCounts = countBy(
    byArea.flatMap(({ wire }) =>
      (wire.eligibilityAreas ?? []).map(({ codeValueId }) => codeValueId)
    )
  );
  return {
    floorRates: (['90', '88'] as const).map((floorRate) => ({
      floorRate,
      count: byFloor.filter((notice) => matches(notice, { floorRate })).length
    })),
    floorRateUnobserved: byFloor.filter(({ wire }) => wire.floorRate === null).length,
    changeKinds: (['rebid', 'amended'] as const).map((changeKind) => ({
      changeKind,
      count: byKind.filter((notice) => matches(notice, { changeKind })).length
    })),
    announcedToday: without(all, query, 'fresh').filter(({ announcedOn }) => announcedOn === today)
      .length,
    closingDays: [...countBy(byDay.map(({ closesOn }) => closesOn))]
      .map(([day, count]) => ({ day, count }))
      .toSorted((left, right) => left.day.localeCompare(right.day)),
    closingUnobserved: 0,
    closingHours: {
      day: facetDay,
      counts: Array.from({ length: 24 }, (_, hour) => hours.get(hour) ?? 0)
    },
    eligibilitySidos: WORK_SIDOS.map(({ whole, sigungus, shapeKeys }) => ({
      sido: whole,
      shapeKeys,
      count: withArea([whole.codeValueId, ...sigungus.map(({ area }) => area.codeValueId)])
    })).filter(({ count }) => count > 0),
    eligibilityAreas: areas
      .flatMap(({ area, whole }) => {
        const count = areaCounts.get(area.codeValueId);
        if (count === undefined) return [];
        return query.include?.includes('area-with-sido')
          ? [{ area, count, countWithSido: withArea([area.codeValueId, whole.codeValueId]) }]
          : [{ area, count }];
      })
      .slice(0, 200),
    eligibilityUnobserved: areaUnobserved,
    // 서버처럼, 지역 모름을 빼 달라는 말이 없으면 그 공고도 함께 센다.
    areaSetCount:
      query.facetAreas === undefined
        ? null
        : withArea(query.facetAreas) +
          (query.eligibilityUnknown === 'exclude' ? 0 : areaUnobserved),
    items: itemCounts(byItem),
    itemUnobserved: byItem.filter(({ items }) => items.length === 0).length
  };
}

export function noticeSummaryResponse(all: readonly WorkNotice[], query: OpenAuctionSummaryQuery) {
  const today = kstDateOf(instantSecondsIso(Date.now()));
  const found = all.filter((notice) => matches(notice, query));
  const byItem = without(all, query, 'item');
  const next = found[0];
  return openAuctionSummaryV1ResponseSchema.parse({
    totalCount: found.length,
    organizationCount: new Set(found.map(({ wire }) => wire.organization?.organizationId)).size,
    tabs: {
      closingToday: found.filter(({ closesOn }) => closesOn === today).length,
      openedToday: found.filter(({ announcedOn }) => announcedOn === today).length
    },
    announcedUnobservedCount: 0,
    floorShares: [],
    sidoCounts: [],
    sigunguCounts: [],
    regionUnobservedCount: found.length,
    itemCounts: itemCounts(byItem),
    itemUnobservedCount: byItem.filter(({ items }) => items.length === 0).length,
    calendar: [],
    latestObservedAt: found[0]?.wire.observedAt ?? null,
    nextClosingDay:
      next === undefined
        ? null
        : {
            date: next.closesOn,
            count: found.filter(({ closesOn }) => closesOn === next.closesOn).length
          },
    ...(query.include?.includes('facets') ? { facets: facetsOf(all, query, today) } : {}),
    meta: {
      asOf: instantSecondsIso(Date.now()),
      calendarFrom: query.calendarFrom,
      calendarTo: query.calendarTo,
      openAuctionSnapshotBuild: lineage('open-auctions-v2', null)
    }
  });
}
