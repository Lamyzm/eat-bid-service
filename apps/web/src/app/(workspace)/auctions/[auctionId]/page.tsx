/**
 * @module 책임: 공고 상세(`/auctions/[auctionId]`)에서 주소의 공고와 사업장을 읽고 첫 읽기를 브라우저 캐시로 넘긴 뒤, 칸 다섯을 판에 놓는다. 칸 하나는 폴더
 * 하나이고, 칸의 자리(`AuctionTiles`)는 읽는 동안의 뼈대와 읽은 뒤가 함께 쓴다(#1181, #1183).
 */
import { systemClock } from '@eatbid/domain';
import { HydrationBoundary } from '@tanstack/react-query';
import { notFound } from 'next/navigation';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';
import { Suspense, type ReactNode } from 'react';

import {
  getCurrentSessionFromServer,
  getMyAuctionModelValuesFromServer,
  getMyAuctionOutcomeFromServer,
  getResultMethodsFromServer,
  listMyBusinessesFromServer,
  myAuctionQueryKeys,
  myBusinessesCacheKey,
  resultBoardQueryKeys
} from '@/api/account/server';
import { analysisQueryKeys, findAnalysisDistributionFromServer } from '@/api/analysis/server';
import {
  auctionQueryKeys,
  getAuctionFromServer,
  listAuctionRostersFromServer,
  parseAuctionId
} from '@/api/auctions/server';
import {
  listOrganizationBiddersFromServer,
  listOrganizationRoundsFromServer,
  organizationQueryKeys
} from '@/api/organizations/server';
import { firmPagesOpen } from '@/shared/lib/firm-pages';
import { ReadFailure } from '@/shared/ui/empty-state';
import {
  BoardCell,
  BoardColumn,
  BoardRow,
  BoardScreen,
  BoardStrip,
  type PhoneSize
} from '@/shared/ui/expand-board/board-layout';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';
import { constructMetadata } from '@/shell/site/metadata';

import { AuctionBoard } from './_components/auction-board';
import { AuctionHeaderRow } from './_components/auction-header-row';
import { AuctionProvider } from './_components/auction-provider';
import { AuctionSkeleton, AuctionTileSkeleton } from './_components/auction-skeleton';
import { NoticeStripSkeleton } from './_components/notice-strip';
import { NoticeTile } from './_components/notice-tile';
import { FirmsTile } from './_firms/components/firms-tile';
import { FIRMS_TILE } from './_firms/utils/tile';
import { PastTile } from './_past/components/past-tile';
import { PAST_TILE } from './_past/utils/tile';
import { RegionTile } from './_region/components/region-tile';
import { REGION_TILE } from './_region/utils/tile';
import { ReplayFaceSkeleton } from './_replay/components/replay-skeleton';
import { ReplayTile } from './_replay/components/replay-tile';
import { REPLAY_TILE } from './_replay/utils/tile';
import { ROSTER_TILE } from './_roster/utils/tile';
import { auctionSearchParsers } from './_utils/auction-search';
import { stripFacts, stripHeight, UNREAD_STRIP } from './_utils/strip-height';
import { loadAuction, type AuctionLoad } from './load-auction';

export const metadata = constructMetadata({ title: '공고' });

type Props = PageProps<'/auctions/[auctionId]'>;
const loadSearch = createLoader(auctionSearchParsers);

/** 칸의 자리다. 읽는 동안의 뼈대와 읽은 뒤의 칸이 같은 배치에 선다. */
function AuctionTiles({
  stripPhone = UNREAD_STRIP,
  roster,
  past,
  region,
  replay,
  firms
}: Readonly<Record<'roster' | 'past' | 'region' | 'replay' | 'firms', ReactNode>> & {
  /** 휴대폰에서 파란 칸이 설 높이다. 사업장 수를 모르는 동안에는 열 곳의 높이다. */
  readonly stripPhone?: PhoneSize;
}) {
  return (
    <BoardColumn share={1}>
      <BoardStrip share={25} phone={stripPhone} tile={roster} />
      <BoardRow share={75}>
        <BoardCell share={71} phone='26rem' tile={past} />
        <BoardColumn share={29}>
          <BoardCell share={49} phone='17rem' tile={replay} />
          <BoardRow share={51}>
            <BoardCell share={1} phone='half' tile={region} />
            <BoardCell share={1} phone='half' tile={firms} />
          </BoardRow>
        </BoardColumn>
      </BoardRow>
    </BoardColumn>
  );
}

function AuctionFallback() {
  return (
    <AuctionSkeleton>
      <AuctionTiles
        roster={<AuctionTileSkeleton {...ROSTER_TILE} face={<NoticeStripSkeleton />} />}
        past={<AuctionTileSkeleton {...PAST_TILE} />}
        region={<AuctionTileSkeleton {...REGION_TILE} />}
        replay={<AuctionTileSkeleton {...REPLAY_TILE} face={<ReplayFaceSkeleton />} />}
        firms={<AuctionTileSkeleton {...FIRMS_TILE} />}
      />
    </AuctionSkeleton>
  );
}

/** 읽은 것만 넘긴다. 못 읽은 것은 비워 두어 브라우저가 다시 부르고, 그래도 실패하면 그 칸이 말한다. */
function hydrationOf({
  scope,
  notice,
  reads,
  valued,
  first
}: Extract<AuctionLoad, { kind: 'ready' }>) {
  const { auctionId } = notice;
  return dehydrateServerReads(
    [
      { queryKey: myAuctionQueryKeys.outcome(scope, auctionId), data: first.outcome },
      { queryKey: myBusinessesCacheKey(scope), data: first.businesses },
      { queryKey: auctionQueryKeys.rosters([auctionId]), data: first.roster },
      { queryKey: analysisQueryKeys.distribution(reads.market), data: first.market },
      { queryKey: myAuctionQueryKeys.modelValues(scope, valued), data: first.values },
      {
        queryKey: resultBoardQueryKeys.methods(
          scope,
          { ...reads.year, businessIds: valued.businessIds },
          'span'
        ),
        data: first.year
      },
      ...(reads.rounds === null
        ? []
        : [
            {
              queryKey: organizationQueryKeys.rounds(
                reads.rounds.organizationId,
                reads.rounds.query
              ),
              data: first.rounds
            }
          ]),
      ...(reads.bidders === null
        ? []
        : [
            {
              queryKey: organizationQueryKeys.bidders(
                reads.bidders.organizationId,
                reads.bidders.query
              ),
              data: first.bidders
            }
          ])
    ].filter((entry) => entry.data !== null)
  );
}

async function AuctionLoader({ params, searchParams }: Props) {
  const [{ auctionId }, { biz }] = await Promise.all([params, loadSearch(searchParams)]);
  // 요청 시각은 여기서 한 번 정한다. 지난 1년의 끝과 남은 시간이 같은 시각을 본다.
  const asOf = systemClock.now().toString();
  const load = await loadAuction({
    auctionId,
    asOf,
    picked: biz,
    parseId: parseAuctionId,
    readAuction: getAuctionFromServer,
    readSession: getCurrentSessionFromServer,
    readBusinesses: listMyBusinessesFromServer,
    readOutcome: getMyAuctionOutcomeFromServer,
    readRounds: listOrganizationRoundsFromServer,
    readBidders: listOrganizationBiddersFromServer,
    readMarket: findAnalysisDistributionFromServer,
    readRosters: listAuctionRostersFromServer,
    readValues: getMyAuctionModelValuesFromServer,
    readYear: getResultMethodsFromServer
  });
  switch (load.kind) {
    case 'not-found':
      notFound();
    case 'failed':
      return (
        <BoardScreen header={<AuctionHeaderRow title='공고' />}>
          <ReadFailure subject='공고' />
        </BoardScreen>
      );
    case 'ready': {
      const { scope, notice, reads, first } = load;
      return (
        <HydrationBoundary state={hydrationOf(load)}>
          <NuqsAdapter>
            <AuctionProvider value={{ scope, notice, reads, asOf, firmPages: firmPagesOpen() }}>
              <AuctionBoard>
                <AuctionTiles
                  stripPhone={stripHeight(
                    stripFacts({
                      outcome: first.outcome?.kind === 'outcome' ? first.outcome.response : null,
                      count: first.businesses?.businesses.length ?? 0,
                      hasRebid: notice.rebid !== null
                    })
                  )}
                  roster={<NoticeTile />}
                  past={<PastTile />}
                  region={<RegionTile />}
                  replay={<ReplayTile />}
                  firms={<FirmsTile />}
                />
              </AuctionBoard>
            </AuctionProvider>
          </NuqsAdapter>
        </HydrationBoundary>
      );
    }
  }
}

// params와 searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다. 첫 읽기 뼈대는 이
// Suspense 하나가 맡고 `loading.tsx`는 두지 않는다 — 칸의 배치와 뼈대를 이 파일 한 곳에서 고치게 한다.
export default function AuctionPage(props: Props) {
  return (
    <Suspense fallback={<AuctionFallback />}>
      <AuctionLoader {...props} />
    </Suspense>
  );
}
