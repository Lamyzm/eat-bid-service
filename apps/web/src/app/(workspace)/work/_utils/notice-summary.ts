/** @module 책임: 화면이 읽은 거름과 건수의 꼴을 정한다. 읽는 일은 `_hooks/`가 하고, 순수 판단(`present-*`)은 이 꼴만 안다. */
import type { OpenAuctionFacets } from '@eatbid/contracts/api/v1/auctions';

import type { AreaBasis, AreaScope } from './areas';
import type { NoticeFilter } from './notice-input';

export interface NoticeFilterRead {
  readonly filter: NoticeFilter;
  readonly areas: AreaScope;
  readonly basis: AreaBasis;
  /** `최근 넣은` 칩이 켤 지역이다. 넣은 기록이 없으면 비어 있다. */
  readonly recentIds: readonly string[];
  /** 거름과 무관한 전체 수다. */
  readonly open: { readonly total: number; readonly announcedToday: number };
}

export interface NoticeSummary extends NoticeFilterRead {
  readonly total: number;
  readonly facets: OpenAuctionFacets;
}
