/**
 * @module 책임: 결과(`/results`)에서 주소의 기간과 사업장을 읽고 첫 읽기를 브라우저 캐시로 넘긴 뒤, 칸을 판에 놓는다. 칸 하나는 폴더 하나다. 칸을 뺄 때는 폴더를
 * 지우고 이 파일에서 그 칸의 import, 자리(`ResultTiles`), 뼈대, 칸을 놓은 줄을 지운다. 그 칸만 쓰던 서버 읽기(`load-result-board.ts`와 아래 `spans`)와 주소 값(`_utils/board-search.ts`)도 함께 지운다(#1180).
 */
import { systemClock } from '@eatbid/domain';
import { HydrationBoundary } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';
import { Suspense, type ReactNode } from 'react';

import {
  getCurrentSessionFromServer,
  getResultMethodsFromServer,
  getResultPeriodsFromServer,
  getResultWinnersFromServer,
  listMyBusinessesFromServer,
  listResultAuctionsFromServer,
  myBusinessesCacheKey,
  resultBoardQueryKeys
} from '@/api/account/server';
import { getIntakeMarksFromServer, intakeQueryKeys } from '@/api/intake/server';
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

import { BlankBoard } from './_components/blank-board';
import { BoardFrame } from './_components/board-frame';
import { BoardHeaderRow } from './_components/board-header-row';
import { BoardProvider } from './_components/board-provider';
import { BoardSkeleton, TileSkeleton } from './_components/board-skeleton';
import { ModelTile } from './_replay/components/model-tile';
import { MODEL_TILE } from './_replay/utils/tile';
import { MylistTile } from './_mylist/components/mylist-tile';
import { FIRST_LIST } from './_mylist/utils/first-list';
import { MYLIST_TILE } from './_mylist/utils/tile';
import { NearTile } from './_near/components/near-tile';
import { NEAR_TILE } from './_near/utils/tile';
import { TakerTile } from './_taker/components/taker-tile';
import { TAKER_TILE } from './_taker/utils/tile';
import { TrendTile } from './_trend/components/trend-tile';
import { TREND_TILE } from './_trend/utils/tile';
import { boardSearchParsers } from './_utils/board-search';
import { WinsTile } from './_wins/components/wins-tile';
import { WINS_TILE } from './_wins/utils/tile';
import { loadResultBoard, type ResultBoardLoad } from './load-result-board';

export const metadata = constructMetadata({ title: '결과' });

type Props = PageProps<'/results'>;
type Shown = Extract<ResultBoardLoad, { kind: 'ready' | 'blank' }>;
const loadSearch = createLoader(boardSearchParsers);

/** 칸의 자리다. 읽는 동안의 뼈대와 읽은 뒤의 칸이 같은 배치에 선다. */
function ResultTiles({
  wins,
  trend,
  near,
  model,
  taker,
  mylist
}: Readonly<Record<'wins' | 'trend' | 'near' | 'model' | 'taker' | 'mylist', ReactNode>>) {
  return (
    <>
      <BoardColumn share={7}>
        <BoardCell share={8} phone='full' tile={wins} />
        <BoardCell share={7} phone='full' tile={trend} />
      </BoardColumn>
      <BoardColumn share={10}>
        <BoardCell share={8} phone='tall' tile={near} />
        <BoardRow share={7}>
          <BoardCell share={1} tile={model} />
          <BoardCell share={1} tile={taker} />
        </BoardRow>
      </BoardColumn>
      <BoardCell share={7} phone='tall' tile={mylist} />
    </>
  );
}

function BoardFallback() {
  return (
    <BoardSkeleton>
      <ResultTiles
        wins={<TileSkeleton {...WINS_TILE} />}
        trend={<TileSkeleton {...TREND_TILE} />}
        near={<TileSkeleton {...NEAR_TILE} />}
        model={<TileSkeleton {...MODEL_TILE} />}
        taker={<TileSkeleton {...TAKER_TILE} />}
        mylist={<TileSkeleton {...MYLIST_TILE} />}
      />
    </BoardSkeleton>
  );
}

/** 읽은 것만 넘긴다. 못 읽은 것은 비워 두어 브라우저가 다시 부르고, 그래도 실패하면 그 칸이 말한다. */
function hydrationOf(load: Shown) {
  const { owner, reads } = load;
  const shared = [
    { queryKey: myBusinessesCacheKey(owner), data: reads.businesses },
    { queryKey: intakeQueryKeys.marks(), data: reads.marks }
  ];
  const spans =
    load.kind === 'blank'
      ? []
      : [
          {
            queryKey: resultBoardQueryKeys.periods(owner, load.recentScope, 'months'),
            data: reads.recent
          },
          {
            queryKey: resultBoardQueryKeys.periods(owner, load.scope, 'face'),
            data: reads.periods
          },
          {
            queryKey: resultBoardQueryKeys.methods(owner, load.scope, 'span'),
            data: reads.methods
          },
          { queryKey: resultBoardQueryKeys.winners(owner, load.scope, null), data: reads.winners },
          {
            queryKey: resultBoardQueryKeys.auctions(owner, load.scope, FIRST_LIST),
            data: reads.auctions === null ? null : { pages: [reads.auctions], pageParams: [null] }
          }
        ];
  return dehydrateServerReads([...shared, ...spans].filter((entry) => entry.data !== null));
}

async function BoardLoader({ searchParams }: Props) {
  const { biz, m } = await loadSearch(searchParams);
  const load = await loadResultBoard({
    businessIds: biz,
    period: m,
    thisMonth: systemClock
      .now()
      .toZonedDateTimeISO('Asia/Seoul')
      .toPlainDate()
      .toPlainYearMonth()
      .toString(),
    readPeriods: getResultPeriodsFromServer,
    readMethods: getResultMethodsFromServer,
    readWinners: getResultWinnersFromServer,
    readAuctions: listResultAuctionsFromServer,
    readBusinesses: listMyBusinessesFromServer,
    readSession: getCurrentSessionFromServer,
    readMarks: getIntakeMarksFromServer
  });
  switch (load.kind) {
    case 'forbidden':
      return (
        <BoardScreen header={<BoardHeaderRow />}>
          <ForbiddenNotice />
        </BoardScreen>
      );
    case 'failed':
      return (
        <BoardScreen header={<BoardHeaderRow />}>
          <ReadFailure subject='결과' />
        </BoardScreen>
      );
    case 'blank':
      return (
        <Loaded load={load}>
          <BlankBoard reason={load.reason} />
        </Loaded>
      );
    case 'ready':
      return (
        <Loaded load={load}>
          <BoardFrame>
            <ResultTiles
              wins={<WinsTile />}
              trend={<TrendTile />}
              near={<NearTile />}
              model={<ModelTile />}
              taker={<TakerTile />}
              mylist={<MylistTile />}
            />
          </BoardFrame>
        </Loaded>
      );
  }
}

function Loaded({ load, children }: { readonly load: Shown; readonly children: ReactNode }) {
  const { owner, thisMonth, landingMonth } = load;
  return (
    <HydrationBoundary state={hydrationOf(load)}>
      <NuqsAdapter>
        <BoardProvider value={{ owner, thisMonth, landingMonth, firmPages: firmPagesOpen() }}>
          {children}
        </BoardProvider>
      </NuqsAdapter>
    </HydrationBoundary>
  );
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다. 첫 읽기 뼈대는 이 Suspense 하나가
// 맡고 `loading.tsx`는 두지 않는다 — 그 파일은 `results/others`까지 감싸 다른 화면의 뼈대를 먼저 띄운다(#1151).
export default function ResultsPage(props: Props) {
  return (
    <Suspense fallback={<BoardFallback />}>
      <BoardLoader {...props} />
    </Suspense>
  );
}
