/**
 * @module 책임: 하루의 공고를 묻는 말과 그 답에서 홈이 쓰는 수를 정한다. 거름은 넣을 공고 화면의 규칙 그대로라 두 화면의 건수가 같고, 서버의 첫 읽기와 브라우저가 이
 * 함수로 같은 key를 만든다.
 */
import type { OpenAuctionListV1Response, OpenAuctionSummaryV1Response } from '@/api/auctions';
import type { MyBidHistorySummaryV1Response } from '@eatbid/contracts/api/v1/me';

import { presentFilter } from '@/entities/open-notice/utils/notice-filter';
import {
  listInputOf,
  summaryInputOf,
  type NoticeFilter
} from '@/entities/open-notice/utils/notice-input';
import { NO_CONDITIONS } from '@/entities/open-notice/utils/notice-search';

import type { BuiltRead } from '@/app/(workspace)/home/_utils/intake-mark';
import { nextClosingDay } from './day-board';
import type { DayAhead } from './day-count';

export function dayFilter(
  day: string,
  today: string,
  catalog: OpenAuctionSummaryV1Response,
  history: MyBidHistorySummaryV1Response
): NoticeFilter {
  return presentFilter({ ...NO_CONDITIONS, day }, today, catalog, history).filter;
}

export const dayListInput = listInputOf;
export const daySummaryInput = (filter: NoticeFilter) => summaryInputOf(filter, []);

/** 요약과 목록이 나온 공고 build다. 공고 갈래만 읽는다. */
export function noticesBuilt({
  meta
}:
  | Pick<OpenAuctionSummaryV1Response, 'meta'>
  | Pick<OpenAuctionListV1Response, 'meta'>): BuiltRead {
  return { asOf: meta.asOf, builds: { notices: meta.openAuctionSnapshotBuild.buildId } };
}

/** 칸마다의 수를 싣지 않은 답이면 null이다. */
export function dayAhead(day: string, response: OpenAuctionSummaryV1Response): DayAhead | null {
  const { facets } = response;
  if (facets === undefined) return null;
  // 하한율을 관측하지 못한 공고는 어느 하한율을 골라도 남아 두 수에 함께 들어 있다.
  const floor88 = facets.floorRates.find(({ floorRate }) => floorRate === '88')?.count ?? 0;
  return {
    summary: {
      day,
      closingHours: facets.closingHours.counts,
      floor88Count: Math.max(0, floor88 - facets.floorRateUnobserved)
    },
    nextDay: nextClosingDay(facets.closingDays, day),
    built: noticesBuilt(response)
  };
}
