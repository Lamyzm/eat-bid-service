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
import { withReplayValue } from '@/entities/auction-ledger/utils/replay-values';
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
    // `이 학교에서 내 성적`의 eatbid 값은 지금 방식으로 다시 계산한 값이다(PDR-0034). 성적·결과 화면과 같은 정의로 센다.
    readLedger: async (input) => {
      const read = await getOrganizationAuctionLedgerFromServer({ ...input, replay: true });
      return read.kind !== 'ledger'
        ? read
        : {
            ...read,
            response: { ...read.response, rows: read.response.rows.map(withReplayValue) }
          };
    },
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
