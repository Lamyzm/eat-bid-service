/**
 * @module 책임: 지역 상세 route에서 주소의 참가제한지역 id와 검색 값(기간·조건)을 읽고, 지역 상세 조회 묶음을 Suspense 안에서 조립해 화면에
 * 넘긴다. 없는 지역은 `notFound()`로 보낸다.
 */
import { notFound } from 'next/navigation';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import {
  getMyAreaRecordFromServer,
  getWorkBoardFromServer,
  listMyBusinessesFromServer
} from '@/api/account/server';
import {
  getAreaDistributionFromServer,
  getAreaSummaryFromServer,
  getNationalAreasFromServer,
  listAreaAwardPointsFromServer,
  listAreaOrganizationsFromServer,
  listAreaWinnersFromServer
} from '@/api/analysis/server';
import { constructMetadata } from '@/shell/site/metadata';

import { AreaScreen } from './_components/area-screen';
import { AreaScreenSkeleton } from './_components/area-screen-skeleton';
import { areaSearchParsers } from './_utils/area-search';
import { loadArea } from './load-area';

export const metadata = constructMetadata({ title: '지역 상세' });

type Props = PageProps<'/analysis/areas/[eligibilityAreaId]'>;
const loadSearch = createLoader(areaSearchParsers);

async function AreaLoader({ params, searchParams }: Props) {
  const [{ eligibilityAreaId }, search] = await Promise.all([params, loadSearch(searchParams)]);
  const view = await loadArea(eligibilityAreaId, search, {
    readSummary: getAreaSummaryFromServer,
    readDistribution: getAreaDistributionFromServer,
    readOrganizations: listAreaOrganizationsFromServer,
    readWinners: listAreaWinnersFromServer,
    readAwardPoints: listAreaAwardPointsFromServer,
    readNational: getNationalAreasFromServer,
    readBusinesses: listMyBusinessesFromServer,
    readRecord: getMyAreaRecordFromServer,
    readBoard: getWorkBoardFromServer
  });
  if (view.kind === 'not-found') notFound();
  return <AreaScreen view={view} period={search.period} />;
}

// params·searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function AreaDetailPage(props: Props) {
  return (
    <Suspense fallback={<AreaScreenSkeleton />}>
      <AreaLoader {...props} />
    </Suspense>
  );
}
