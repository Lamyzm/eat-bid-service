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
  /** 거름이 없을 때의 수다. 어느 거름의 수도 이보다 크지 않아, 수가 설 자리의 폭과 막대의 날짜를 이것으로 미리 정한다. */
  readonly open: { readonly total: number; readonly facets: OpenAuctionFacets };
}

export interface NoticeSummary extends NoticeFilterRead {
  readonly total: number;
  readonly facets: OpenAuctionFacets;
  /** 이 건수가 참가제한지역 모름인 공고까지 센 답인가다. 거름을 바꾼 직후에는 앞 거름의 답이 잠깐 남는다. */
  readonly unknownCounted: boolean;
}
