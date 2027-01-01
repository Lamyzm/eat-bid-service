/**
 * @module 책임: 주소의 거름에 최근 1년 동안 넣은 지역·품목과 지역 이름을 더해, 목록과 요약이 함께 쓰는 거름 하나로 만든다. 서버의 첫 읽기와 브라우저가 이 함수로
 * 같은 거름을 만든다.
 */
import type { OpenAuctionSummaryV1Response } from '@eatbid/contracts/api/v1/auctions';
import type { NationalAreasV1Response } from '@eatbid/contracts/api/v1/analysis';
import type { MyBidHistorySummaryV1Response } from '@eatbid/contracts/api/v1/me';

import { presentBasis, resolveAreas, type AreaBasis } from './areas';
import { recentItems, resolveItems } from './items';
import type { NoticeSearch } from './notice-search';
import type { NoticeFilterRead } from './notice-summary';

type Narrowed = Omit<NoticeFilterRead, 'open'>;

export function narrowNotices(
  search: NoticeSearch,
  basis: AreaBasis,
  items: ReturnType<typeof recentItems>,
  today: string
): Narrowed {
  const areas = resolveAreas({ chosen: search.area, without: search.without }, basis);
  return {
    filter: { search, areaIds: areas.ids, items: resolveItems(search, items), today },
    areas,
    basis,
    recentIds: resolveAreas({ chosen: null, without: [] }, basis).ids
  };
}

export function presentFilter(
  search: NoticeSearch,
  today: string,
  catalog: OpenAuctionSummaryV1Response,
  history: MyBidHistorySummaryV1Response,
  national: NationalAreasV1Response | null = null
): Narrowed {
  const basis = presentBasis(catalog, history, national);
  return narrowNotices(search, basis, recentItems(history), today);
}
