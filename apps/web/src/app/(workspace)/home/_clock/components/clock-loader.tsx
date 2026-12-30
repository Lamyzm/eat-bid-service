/** @module 책임: 시계 칸의 첫 읽기를 서버가 마쳐 브라우저 캐시로 넘긴다. 다른 칸을 기다리게 하지 않게 이 칸만 늦게 흘려보낸다(`page.tsx`의 `Suspense`). */
import { HydrationBoundary } from '@tanstack/react-query';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';
import type { ReactNode } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import {
  listMyEnteredAmountsFromServer,
  listMyNoticeValueStatesFromServer,
  myNoticeQueryKeys,
  summarizeMyBidHistoryFromServer
} from '@/api/account/server';
import {
  listOpenAuctionsFromServer,
  NOTICE_DAY_INCLUDE,
  NOTICE_SUMMARY_INCLUDE,
  noticePageInput,
  noticeQueryKeys,
  summarizeOpenAuctionsFromServer
} from '@/api/auctions/server';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';

import { loadDay, type DayFirstReads } from '@/app/(workspace)/home/load-day';
import { ClockTile } from './clock-tile';

function hydrationOf(
  scope: PrivateWorkspaceScope,
  businessIds: readonly string[],
  { history, entered, catalog, days }: DayFirstReads
) {
  return dehydrateServerReads(
    [
      { queryKey: myNoticeQueryKeys.bidHistory(scope, businessIds), data: history },
      { queryKey: myNoticeQueryKeys.enteredAmounts(scope, businessIds), data: entered },
      { queryKey: noticeQueryKeys.summary(catalog.input), data: catalog.data },
      ...days.flatMap(({ summary, list, states }) => [
        { queryKey: noticeQueryKeys.day(summary.input), data: summary.data },
        ...(list?.data == null
          ? []
          : [
              {
                queryKey: noticeQueryKeys.list(list.input),
                data: { pages: [list.data], pageParams: [null] }
              }
            ]),
        ...states.map(({ input, data }) => ({
          queryKey: myNoticeQueryKeys.states(scope, businessIds, input),
          data
        }))
      ])
    ].filter((entry) => entry.data !== null)
  );
}

export async function ClockLoader({
  scope,
  businessIds,
  home,
  openings
}: {
  readonly scope: PrivateWorkspaceScope;
  readonly businessIds: readonly string[];
  /** 홈 집계를 못 읽었으면 null이다. 칸이 그 실패를 말한다. */
  readonly home: MyHomeV2Response | null;
  readonly openings: ReactNode;
}) {
  // 사업장이 없는 계정은 번호를 적는 칸이라 읽을 공고가 없다.
  const reads =
    home === null || home.businesses.length === 0
      ? null
      : await loadDay({
          home,
          businessIds,
          readHistory: summarizeMyBidHistoryFromServer,
          readEntered: listMyEnteredAmountsFromServer,
          readCatalog: (input) =>
            summarizeOpenAuctionsFromServer({ ...input, include: NOTICE_SUMMARY_INCLUDE }),
          readDay: (input) =>
            summarizeOpenAuctionsFromServer({ ...input, include: NOTICE_DAY_INCLUDE }),
          readList: async (input) => {
            const read = await listOpenAuctionsFromServer(noticePageInput(input, null));
            return read.kind === 'page' ? read.response : null;
          },
          readStates: listMyNoticeValueStatesFromServer
        });
  return (
    <HydrationBoundary state={reads === null ? undefined : hydrationOf(scope, businessIds, reads)}>
      <ClockTile openings={openings} />
    </HydrationBoundary>
  );
}
