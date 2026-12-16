/**
 * @module 책임: 학교 route에서 주소의 숫자 기관 ID와 요청 시각을 읽고, 학교 상세 조회를 Suspense 안에서 조립해 화면에 넘긴다. 주소 검색
 * 상태(고른 사업장·지난 공고 조건)는 이 경계 안에서 nuqs adapter를 새로 단다. 없는 학교는 `notFound()`로 보낸다.
 */
import { systemClock } from '@eatbid/domain';
import { notFound } from 'next/navigation';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { Suspense } from 'react';

import {
  getMyAuctionBidValuesFromServer,
  getOrganizationAuctionLedgerFromServer,
  listMyBusinessesFromServer
} from '@/api/account/server';
import { listOpenAuctionsFromServer } from '@/api/auctions/server';
import {
  getOrganizationProfileFromServer,
  listOrganizationBiddersFromServer
} from '@/api/organizations/server';
import { constructMetadata } from '@/shell/site/metadata';

import { SchoolScreen } from './_components/school-screen';
import { SchoolScreenSkeleton } from './_components/school-screen-skeleton';
import { loadOrganization } from './load-organization';

export const metadata = constructMetadata({ title: '학교' });

type Props = PageProps<'/organizations/[organizationId]'>;

async function SchoolLoader({ params }: Props) {
  const { organizationId } = await params;
  const view = await loadOrganization({
    organizationId,
    // 요청 시각은 여기서 한 번 정한다. 열린 공고의 남은 시간이 같은 시각을 본다.
    now: systemClock.now().toString(),
    readBusinesses: listMyBusinessesFromServer,
    readLedger: getOrganizationAuctionLedgerFromServer,
    readProfile: getOrganizationProfileFromServer,
    readBidders: listOrganizationBiddersFromServer,
    readOpenAuctions: listOpenAuctionsFromServer,
    readBidValues: getMyAuctionBidValuesFromServer
  });
  if (view.kind === 'not-found') notFound();
  return (
    <NuqsAdapter>
      <SchoolScreen view={view} />
    </NuqsAdapter>
  );
}

// params를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function SchoolPage(props: Props) {
  return (
    <Suspense fallback={<SchoolScreenSkeleton />}>
      <SchoolLoader {...props} />
    </Suspense>
  );
}
