/**
 * @module 책임: 공고 상세 route에서 주소의 공고 id와 요청 시각을 읽고, 공고·사업장·장부·명단·개찰 전 값 조회를 Suspense 안에서 조립한다.
 */
import { systemClock } from '@eatbid/domain';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import {
  getBusinessAuctionLedgerFromServer,
  getBusinessBidValueFromServer,
  getOrganizationAuctionLedgerFromServer,
  listMyBusinessesFromServer
} from '@/api/account/server';
import {
  getAuctionFromServer,
  getAuctionRosterFromServer,
  parseAuctionId
} from '@/api/auctions/server';

import { DetailScreen } from './_components/detail-screen';
import { DetailScreenSkeleton } from './_components/detail-screen-skeleton';
import { loadAuctionDetail } from './load-auction-detail';

type Props = PageProps<'/auctions/[auctionId]'>;

async function DetailLoader({ params }: Props) {
  const { auctionId } = await params;
  // 요청 시각은 여기서 한 번 정한다. 개찰 전·뒤 판정과 근거 줄의 12달 창이 같은 시각을 본다.
  const now = systemClock.now();
  const view = await loadAuctionDetail(auctionId, {
    parseId: parseAuctionId,
    now: now.toString(),
    today: now.toZonedDateTimeISO('Asia/Seoul').toPlainDate().toString(),
    readAuction: getAuctionFromServer,
    readBusinesses: listMyBusinessesFromServer,
    readOrganizationLedger: getOrganizationAuctionLedgerFromServer,
    readRoster: getAuctionRosterFromServer,
    readBidValue: getBusinessBidValueFromServer,
    readBusinessLedger: getBusinessAuctionLedgerFromServer
  });
  if (view === null) notFound();
  return <DetailScreen view={view} />;
}

// params를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function AuctionDetailPage(props: Props) {
  return (
    <Suspense fallback={<DetailScreenSkeleton />}>
      <DetailLoader {...props} />
    </Suspense>
  );
}
