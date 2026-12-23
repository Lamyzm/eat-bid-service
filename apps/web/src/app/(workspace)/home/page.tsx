/**
 * @module 책임: 새 홈(`/home`)에서 주소의 사업장을 읽고 첫 읽기를 브라우저 캐시로 넘긴 뒤, 칸을 판에 놓는다. 칸 하나는 폴더 하나다. 칸을 뺄 때는 폴더를 지우고
 * 이 파일에서 그 칸의 import, 자리(`HomeTiles`), 뼈대, 칸을 놓은 줄을 지운다. 1위 업체 칸만 순위를 첫 읽기에 함께 부르므로 `load-home.ts`의 순위 읽기까지
 * 지운다(#1179).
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
import { CLOCK_TILE } from './_clock/utils/tile';
import { HomeBoard } from './_components/home-board';
import { HomeHeaderRow } from './_components/home-header-row';
import { HomeProvider } from './_components/home-provider';
import { HomeSkeleton, HomeTileSkeleton } from './_components/home-skeleton';
import { MissedTile } from './_missed/components/missed-tile';
import { MISSED_TILE } from './_missed/utils/tile';
import { RankTile } from './_rank/components/rank-tile';
import { RANK_TILE } from './_rank/utils/tile';
import { ResultsTile } from './_results/components/results-tile';
import { RESULTS_TILE } from './_results/utils/tile';
import { homeSearchParsers } from './_utils/home-search';
import { loadHome, type HomeFirstReads } from './load-home';

export const metadata = constructMetadata({ title: '홈' });

type Props = PageProps<'/home'>;
const loadSearch = createLoader(homeSearchParsers);

/** 칸의 자리다. 읽는 동안의 뼈대와 읽은 뒤의 칸이 같은 배치에 선다. */
function HomeTiles({
  clock,
  results,
  missed,
  rank
}: Readonly<Record<'clock' | 'results' | 'missed' | 'rank', ReactNode>>) {
  return (
    <>
      <BoardCell share={9} phone='tall' tile={clock} />
      <BoardColumn share={15}>
        <BoardRow share={53}>
          <BoardCell share={15} phone='full' tile={results} />
        </BoardRow>
        <BoardRow share={47}>
          <BoardCell share={5} tile={missed} />
          <BoardCell share={5} tile={rank} />
        </BoardRow>
      </BoardColumn>
    </>
  );
}

function HomeFallback() {
  return (
    <HomeSkeleton>
      <HomeTiles
        clock={<HomeTileSkeleton {...CLOCK_TILE} />}
        results={<HomeTileSkeleton {...RESULTS_TILE} />}
        missed={<HomeTileSkeleton {...MISSED_TILE} />}
        rank={<HomeTileSkeleton {...RANK_TILE} />}
      />
    </HomeSkeleton>
  );
}

/** 읽은 것만 넘긴다. 못 읽은 것은 비워 두어 브라우저가 다시 부르고, 그래도 실패하면 그 칸이 말한다. */
function hydrationOf(
  scope: PrivateWorkspaceScope,
  businessIds: readonly string[],
  { home, ranking, businesses }: HomeFirstReads
) {
  return dehydrateServerReads(
    [
      { queryKey: myHomeQueryKeys.home(scope, businessIds), data: home },
      { queryKey: myHomeQueryKeys.ranking(scope, businessIds, false), data: ranking },
      { queryKey: myBusinessesCacheKey(scope), data: businesses }
    ].filter((entry) => entry.data !== null)
  );
}

async function HomeLoader({ searchParams }: Props) {
  const { biz } = await loadSearch(searchParams);
  const load = await loadHome({
    businessIds: biz,
    readHome: getMyHomeFromServer,
    readRanking: getMyWinnerRankingFromServer,
    readBusinesses: listMyBusinessesFromServer,
    readSession: getCurrentSessionFromServer
  });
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
        <HydrationBoundary state={hydrationOf(load.scope, biz, load.reads)}>
          <NuqsAdapter>
            <HomeProvider value={{ scope: load.scope, firmPages: firmPagesOpen() }}>
              <HomeBoard>
                <HomeTiles
                  clock={<ClockTile />}
                  results={<ResultsTile />}
                  missed={<MissedTile />}
                  rank={<RankTile />}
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
