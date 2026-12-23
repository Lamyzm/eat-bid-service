/**
 * @module 책임: 새 홈(`/home`)에서 주소의 사업장을 읽고 첫 읽기를 브라우저 캐시로 넘긴 뒤, 칸을 판에 놓는다. 칸 하나는 폴더 하나이고, 폴더를 지우면
 * 여기서 그 칸의 줄만 지운다(#1179).
 */
import { HydrationBoundary } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';
import { Suspense, type ReactNode } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import {
  getCurrentSessionFromServer,
  getMyHomeFromServer,
  getMyWinnerRankingFromServer,
  listMyBusinessesFromServer,
  myBusinessesCacheKey,
  myHomeQueryKeys
} from '@/api/account/server';
import {
  ALL_NOTICES,
  getIntakeMarksFromServer,
  getIntakeOpeningsFromServer,
  intakeQueryKeys,
  listRecentNoticesFromServer
} from '@/api/intake/server';
import { ForbiddenNotice } from '@/capabilities/account';
import { firmPagesOpen } from '@/shared/lib/firm-pages';
import { ReadFailure } from '@/shared/ui/empty-state';
import {
  BoardCell,
  BoardColumn,
  BoardRow,
  BoardScreen
} from '@/shared/ui/expand-board/board-layout';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';
import { constructMetadata } from '@/shell/site/metadata';

import { ClockTile } from './_clock/components/clock-tile';
import { HomeBoard } from './_components/home-board';
import { HomeHeaderRow } from './_components/home-header-row';
import { HomeProvider } from './_components/home-provider';
import { HomeSkeleton, HomeTileSkeleton } from './_components/home-skeleton';
import { MissedTile } from './_missed/components/missed-tile';
import { NoticesTile } from './_notices/components/notices-tile';
import { OpeningsTile } from './_openings/components/openings-tile';
import { RankTile } from './_rank/components/rank-tile';
import { ResultsTile } from './_results/components/results-tile';
import { homeSearchParsers } from './_utils/home-search';
import { loadHome, type HomeFirstReads } from './load-home';
import { loadNational, type NationalFirstReads } from './load-national';

export const metadata = constructMetadata({ title: '홈' });

type Props = PageProps<'/home'>;
const loadSearch = createLoader(homeSearchParsers);

/** 칸의 자리다. 읽는 동안의 뼈대와 읽은 뒤의 칸이 같은 배치에 선다. */
function HomeTiles({
  clock,
  results,
  openings,
  missed,
  rank,
  notices
}: Readonly<Record<'clock' | 'results' | 'openings' | 'missed' | 'rank' | 'notices', ReactNode>>) {
  return (
    <>
      <BoardCell share={9} phone='tall' tile={clock} />
      <BoardColumn share={15}>
        <BoardRow share={53}>
          <BoardCell share={8} phone='full' tile={results} />
          <BoardCell share={7} phone='full' tile={openings} />
        </BoardRow>
        <BoardRow share={47}>
          <BoardCell share={5} tile={missed} />
          <BoardCell share={5} tile={rank} />
          <BoardCell share={5} phone='full' tile={notices} />
        </BoardRow>
      </BoardColumn>
    </>
  );
}

function HomeFallback() {
  return (
    <HomeSkeleton>
      <HomeTiles
        clock={<HomeTileSkeleton title='다음 개찰까지' tone='blue' />}
        results={<HomeTileSkeleton title='이번 달 낙찰' tone='grey' />}
        openings={<HomeTileSkeleton title='오늘 전국 개찰' tone='sky' />}
        missed={<HomeTileSkeleton title='놓쳤지만 eatbid면 낙찰' tone='teal' />}
        rank={<HomeTileSkeleton title='낙찰 1위 업체' tone='amber' />}
        notices={<HomeTileSkeleton title='오늘 올라온 공고' tone='grey' />}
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
      { queryKey: intakeQueryKeys.openings(), data: national.openings },
      { queryKey: intakeQueryKeys.recentNotices(ALL_NOTICES), data: national.notices },
      { queryKey: intakeQueryKeys.marks(), data: national.marks }
    ].filter((entry) => entry.data !== null)
  );
}

async function HomeLoader({ searchParams }: Props) {
  const { biz } = await loadSearch(searchParams);
  const [load, national] = await Promise.all([
    loadHome({
      businessIds: biz,
      readHome: getMyHomeFromServer,
      readRanking: getMyWinnerRankingFromServer,
      readBusinesses: listMyBusinessesFromServer,
      readSession: getCurrentSessionFromServer
    }),
    loadNational({
      readOpenings: getIntakeOpeningsFromServer,
      readNotices: listRecentNoticesFromServer,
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
    case 'ready':
      return (
        <HydrationBoundary state={hydrationOf(load.scope, biz, load.reads, national)}>
          <NuqsAdapter>
            <HomeProvider value={{ scope: load.scope, firmPages: firmPagesOpen() }}>
              <HomeBoard>
                <HomeTiles
                  clock={<ClockTile />}
                  results={<ResultsTile />}
                  openings={<OpeningsTile />}
                  missed={<MissedTile />}
                  rank={<RankTile />}
                  notices={<NoticesTile />}
                />
              </HomeBoard>
            </HomeProvider>
          </NuqsAdapter>
        </HydrationBoundary>
      );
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
