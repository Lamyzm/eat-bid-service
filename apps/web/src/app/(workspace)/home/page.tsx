/**
 * @module 책임: 새 홈(`/home`)에서 주소의 사업장을 읽고 첫 읽기를 브라우저 캐시로 넘긴 뒤, 칸을 판에 놓는다. 칸 하나는 폴더 하나다. 칸을 뺄 때는 폴더를 지우고
 * 이 파일에서 그 칸의 import, 자리(`HomeTiles`), 뼈대, 칸을 놓은 줄을 지운다. 첫 읽기에 제 자료를 함께 부르는 칸은 그 읽기와 `hydrationOf`의 줄도 지운다. 1위
 * 업체의 읽기는 `load-home.ts`에, 전국 현황판의 읽기는 `load-national.ts`에, 시계의 읽기는 `load-day.ts`에 있다(#1179, #1182, #1546).
 */
import { systemClock } from '@eatbid/domain';
import { HydrationBoundary } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader, parseAsString } from 'nuqs/server';
import { Suspense, type ReactNode } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import {
  getCurrentSessionFromServer,
  getMyHomeFromServer,
  getMyWinnerRankingFromServer,
  listMyBusinessesFromServer,
  listMyEnteredAmountsFromServer,
  listMyNoticeValueStatesFromServer,
  myBusinessesCacheKey,
  myHomeQueryKeys,
  summarizeMyBidHistoryFromServer
} from '@/api/account/server';
import {
  listOpenAuctionsFromServer,
  NOTICE_DAY_INCLUDE,
  NOTICE_SUMMARY_INCLUDE,
  noticePageInput,
  summarizeOpenAuctionsFromServer
} from '@/api/auctions/server';
import {
  getIntakeMarksFromServer,
  getIntakeRegionCountsFromServer,
  intakeQueryKeys
} from '@/api/intake/server';
import { ForbiddenNotice } from '@/capabilities/account';
import { firmPagesOpen } from '@/shared/lib/firm-pages';
import { ReadFailure } from '@/shared/ui/empty-state';
import {
  BoardCell,
  BoardColumn,
  BoardRow,
  BoardScreen,
  BoardStrip
} from '@/shared/ui/expand-board/board-layout';
import { OPEN_TILE_SEARCH_KEY } from '@/shared/ui/expand-board/open-tile-address';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';
import { constructMetadata } from '@/shell/site/metadata';

import { ClockLoader } from './_clock/components/clock-loader';
import { DayStripSkeleton } from './_clock/components/day-strip';
import { CLOCK_TILE } from './_clock/utils/tile';
import { HomeBoard } from './_components/home-board';
import { HomeHeaderRow } from './_components/home-header-row';
import { HomeProvider } from './_components/home-provider';
import { HomeSkeleton, HomeTileSkeleton } from './_components/home-skeleton';
import { CompareListLoader } from './_missed/components/compare-list-loader';
import { CompareListSkeleton } from './_missed/components/compare-list-skeleton';
import { MissedFaceSkeleton } from './_missed/components/missed-skeleton';
import { MissedTile } from './_missed/components/missed-tile';
import { COMPARE_SEARCH_KEY, compareGroupParser } from './_missed/utils/compare-search';
import { MISSED_TILE } from './_missed/utils/tile';
import { NationalFaceSkeleton } from './_national-board/components/national-face';
import { NationalTile } from './_national-board/components/national-tile';
import { TodayOpenings } from './_national-board/components/today-openings';
import { NATIONAL_TILE } from './_national-board/utils/tile';
import { RankTile } from './_rank/components/rank-tile';
import { RANK_TILE } from './_rank/utils/tile';
import { ResultsTile } from './_results/components/results-tile';
import { RESULTS_TILE } from './_results/utils/tile';
import { homeSearchParsers } from './_utils/home-search';
import { startDay } from './load-day';
import { loadHome, type HomeFirstReads } from './load-home';
import { loadNational, type NationalFirstReads } from './load-national';

export const metadata = constructMetadata({ title: '홈' });

type Props = PageProps<'/home'>;
const loadSearch = createLoader({
  ...homeSearchParsers,
  [COMPARE_SEARCH_KEY]: compareGroupParser,
  [OPEN_TILE_SEARCH_KEY]: parseAsString
});

/** 칸의 자리다. 읽는 동안의 뼈대와 읽은 뒤의 칸이 같은 배치에 선다. */
function HomeTiles({
  clock,
  missed,
  results,
  rank,
  national
}: Readonly<Record<'clock' | 'missed' | 'results' | 'rank' | 'national', ReactNode>>) {
  return (
    <BoardColumn share={1}>
      <BoardStrip share={25} phone='27.5rem' tile={clock} />
      <BoardRow share={75}>
        <BoardCell share={71} phone='62.5rem' tile={missed} />
        <BoardColumn share={29}>
          <BoardCell share={1} phone='11.5rem' tile={results} />
          <BoardCell share={1} phone='13.25rem' tile={rank} />
          <BoardCell share={1} phone='11rem' tile={national} />
        </BoardColumn>
      </BoardRow>
    </BoardColumn>
  );
}

function ClockSkeleton() {
  return <HomeTileSkeleton {...CLOCK_TILE} face={<DayStripSkeleton />} />;
}

function HomeFallback() {
  return (
    <HomeSkeleton>
      <HomeTiles
        clock={<ClockSkeleton />}
        missed={<HomeTileSkeleton {...MISSED_TILE} face={<MissedFaceSkeleton />} />}
        results={<HomeTileSkeleton {...RESULTS_TILE} />}
        rank={<HomeTileSkeleton {...RANK_TILE} />}
        national={<HomeTileSkeleton {...NATIONAL_TILE} face={<NationalFaceSkeleton />} />}
      />
    </HomeSkeleton>
  );
}

/** 읽은 것만 넘긴다. 못 읽은 것은 비워 두어 브라우저가 다시 부르고, 그래도 실패하면 그 칸이 말한다. */
function hydrationOf(
  scope: PrivateWorkspaceScope,
  businessIds: readonly string[],
  { home, ranking, businesses }: HomeFirstReads,
  national: NationalFirstReads
) {
  return dehydrateServerReads(
    [
      { queryKey: myHomeQueryKeys.home(scope, businessIds), data: home },
      { queryKey: myHomeQueryKeys.ranking(scope, businessIds, false), data: ranking },
      { queryKey: myBusinessesCacheKey(scope), data: businesses },
      { queryKey: intakeQueryKeys.regions(), data: national.regions },
      { queryKey: intakeQueryKeys.marks(), data: national.marks }
    ].filter((entry) => entry.data !== null)
  );
}

async function HomeLoader({ searchParams }: Props) {
  const { biz, compare, open } = await loadSearch(searchParams);
  // 여기서 기다리지 않는다. 시계 칸이 홈 집계를 받아 마저 읽는다.
  const loadDay = startDay(
    {
      businessIds: biz,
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
    },
    systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate().toString()
  );
  const [load, national] = await Promise.all([
    loadHome({
      businessIds: biz,
      readHome: getMyHomeFromServer,
      readRanking: getMyWinnerRankingFromServer,
      readBusinesses: listMyBusinessesFromServer,
      readSession: getCurrentSessionFromServer
    }),
    loadNational({
      readRegions: getIntakeRegionCountsFromServer,
      readMarks: getIntakeMarksFromServer
    })
  ]);
  switch (load.kind) {
    case 'forbidden':
      return (
        <BoardScreen header={<HomeHeaderRow />}>
          <ForbiddenNotice />
        </BoardScreen>
      );
    case 'failed':
      return (
        <BoardScreen header={<HomeHeaderRow />}>
          <ReadFailure subject='홈' />
        </BoardScreen>
      );
    case 'ready': {
      const { scope, reads } = load;
      const home = reads.home?.kind === 'home' ? reads.home.response : null;
      const clock = (
        <ClockLoader
          scope={scope}
          businessIds={biz}
          home={home}
          loadDay={loadDay}
          openings={<TodayOpenings />}
        />
      );
      return (
        <HydrationBoundary state={hydrationOf(scope, biz, reads, national)}>
          <NuqsAdapter>
            <HomeProvider value={{ scope, firmPages: firmPagesOpen() }}>
              <HomeBoard>
                <HomeTiles
                  clock={
                    // 시계를 펼친 주소로 들어왔으면 판 전체가 시계다. 뼈대로 먼저 세우면 접힌 배치가 보였다가 커진다.
                    open === CLOCK_TILE.id ? (
                      clock
                    ) : (
                      <Suspense fallback={<ClockSkeleton />}>{clock}</Suspense>
                    )
                  }
                  missed={
                    <MissedTile
                      list={
                        <Suspense fallback={<CompareListSkeleton />}>
                          <CompareListLoader
                            owner={scope}
                            businessIds={biz}
                            home={home}
                            group={compare}
                          />
                        </Suspense>
                      }
                    />
                  }
                  results={<ResultsTile />}
                  rank={<RankTile />}
                  national={<NationalTile />}
                />
              </HomeBoard>
            </HomeProvider>
          </NuqsAdapter>
        </HydrationBoundary>
      );
    }
  }
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다. 첫 읽기 뼈대는 이 Suspense 하나가
// 맡고 `loading.tsx`는 두지 않는다 — 칸의 배치와 뼈대를 이 파일 한 곳에서 고치게 한다.
export default function HomePage(props: Props) {
  return (
    <Suspense fallback={<HomeFallback />}>
      <HomeLoader {...props} />
    </Suspense>
  );
}
