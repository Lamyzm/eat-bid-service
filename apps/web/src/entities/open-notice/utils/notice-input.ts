/**
 * @module 책임: 화면의 거름을 목록과 요약 두 조회의 입력으로 옮긴다. 한 함수가 둘을 만들어 칩과 막대의 수가 눌렀을 때의 목록 수와 같다. 서버와 브라우저가 이
 * 함수로 같은 key를 만든다.
 */
import type {
  OpenAuctionListQuery,
  OpenAuctionSummaryQuery
} from '@eatbid/contracts/api/v1/auctions';

import type { ItemScope } from './items';
import { MAX_SEARCH_LENGTH, type NoticeSearch } from './notice-search';

/** 목록에 보낼 조건이다. 쪽과 덧붙일 칸은 조회가 정한다. */
type ListConditions = Omit<OpenAuctionListQuery, 'state' | 'cursor' | 'limit' | 'include'>;
/** 요약에 보낼 조건이다. */
type SummaryConditions = Omit<OpenAuctionSummaryQuery, 'state' | 'include'>;

export interface NoticeFilter {
  readonly search: NoticeSearch;
  /** 조회에 보내는 지역이다(`resolveAreas`). 전국이면 비어 있다. */
  readonly areaIds: readonly string[];
  readonly items: ItemScope;
  readonly today: string;
}

/** 값이 없는 칸은 싣지 않는다. 계약이 모르는 빈 값을 거부하고, 같은 조건이 다른 key가 된다. */
export function listInputOf({ search, areaIds, items, today }: NoticeFilter): ListConditions {
  const q = search.q.trim().slice(0, MAX_SEARCH_LENGTH);
  return {
    ...(areaIds.length === 0
      ? {}
      : {
          eligibilityArea: [...areaIds],
          ...(search.areaUnknown ? {} : { eligibilityUnknown: 'exclude' as const })
        }),
    ...(items.picked.length === 0
      ? {}
      : {
          items: items.picked.toSorted(),
          ...(items.unknown ? { itemUnknown: 'include' as const } : {})
        }),
    ...(q === '' ? {} : { q, qMatch: 'words' as const }),
    ...(search.day === null
      ? {}
      : {
          closesOn: search.day,
          ...(search.hour === null ? {} : { closesHour: search.hour })
        }),
    ...(search.fresh ? { announcedOn: today } : {}),
    ...(search.rebid ? { changeKind: 'rebid' as const } : {}),
    ...(search.floor === null ? {} : { floorRate: search.floor })
  };
}

/** @param recentIds `최근 넣은` 칩이 켤 지역이다. 그 칩의 수를 함께 센다. */
export function summaryInputOf(
  filter: NoticeFilter,
  recentIds: readonly string[]
): SummaryConditions {
  return {
    ...listInputOf(filter),
    calendarFrom: filter.today,
    calendarTo: filter.today,
    facetDay: filter.search.day ?? filter.today,
    ...(recentIds.length === 0 ? {} : { facetAreas: [...recentIds] })
  };
}

/** 거름 없는 요약이다. `마감 전 N건`과 지역 이름의 원천이다. */
export function catalogInputOf(today: string): SummaryConditions {
  return { calendarFrom: today, calendarTo: today };
}
