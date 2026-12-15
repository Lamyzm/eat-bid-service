/**
 * @module 책임: 공고 상세 route에서 주소의 공고 id와 요청 시각을 읽고, 공고 상세 조회를 Suspense 안에서 조립해 화면에 넘긴다. 주소 검색 상태(탭·
 * 사업장·조건)는 이 경계 안에서 nuqs adapter를 새로 단다.
 */
import { systemClock } from '@eatbid/domain';
import { notFound } from 'next/navigation';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { Suspense } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import {
  getCurrentSessionFromServer,
  getMyAuctionBidValuesFromServer,
  getMyAuctionOutcomeFromServer,
  getOrganizationAuctionLedgerFromServer,
  listMyBusinessesFromServer,
  type CurrentSessionRead
} from '@/api/account/server';
import {
  getAuctionFromServer,
  getAuctionRosterFromServer,
  listOpenAuctionsFromServer,
  parseAuctionId
} from '@/api/auctions/server';
import { constructMetadata } from '@/shell/site/metadata';

import { AuctionScreen } from './_components/auction-screen';
import { AuctionScreenSkeleton } from './_components/auction-screen-skeleton';
import { loadAuction } from './load-auction';

export const metadata = constructMetadata({ title: '공고' });

type Props = PageProps<'/auctions/[auctionId]'>;

function scopeOf(read: CurrentSessionRead): PrivateWorkspaceScope | null {
  if (read.kind !== 'session' || read.response.state !== 'active') return null;
  return {
    principalId: read.response.principalId,
    workspaceId: read.response.workspace.workspaceId
  };
}

async function AuctionLoader({ params }: Props) {
  const { auctionId } = await params;
  // 요청 시각은 여기서 한 번 정한다. 남은 시간·지난 6달 창·계산 시각 글이 같은 시각을 본다.
  const now = systemClock.now().toString();
  const [view, session] = await Promise.all([
    loadAuction({
      auctionId,
      now,
      parseId: parseAuctionId,
      readAuction: getAuctionFromServer,
      readBusinesses: listMyBusinessesFromServer,
      readOutcome: getMyAuctionOutcomeFromServer,
      readBidValues: getMyAuctionBidValuesFromServer,
      readLedger: getOrganizationAuctionLedgerFromServer,
      readRoster: getAuctionRosterFromServer,
      readOpenAuctions: listOpenAuctionsFromServer
    }),
    getCurrentSessionFromServer()
  ]);
  if (view.kind === 'not-found') notFound();
  const scope = scopeOf(session);
  return (
    <NuqsAdapter>
      <AuctionScreen view={view} scope={scope} />
    </NuqsAdapter>
  );
}

// params를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function AuctionPage(props: Props) {
  return (
    <Suspense fallback={<AuctionScreenSkeleton />}>
      <AuctionLoader {...props} />
    </Suspense>
  );
}
