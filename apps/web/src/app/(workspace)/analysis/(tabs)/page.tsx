/**
 * @module 책임: 심화 분석 내 지역 탭 route에서 주소의 기간·사업장·지역을 읽고, 내 지역 조회 묶음을 Suspense 안에서 조립한다.
 */
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import {
  getMyAreaRecordFromServer,
  getMyAreasOverviewFromServer,
  getWorkBoardFromServer,
  listMyBusinessesFromServer
} from '@/api/account/server';
import {
  getAreaDistributionFromServer,
  getAreaSummaryFromServer,
  getNationalAreasFromServer
} from '@/api/analysis/server';
import { analysisSearchParsers } from '@/shared/lib/analysis-search';
import { constructMetadata } from '@/shell/site/metadata';

import { MineScreen } from './_mine/components/mine-screen';
import { MineScreenSkeleton } from './_mine/components/mine-screen-skeleton';
import { loadMyAreas } from './load-my-areas';

export const metadata = constructMetadata({ title: '심화 분석' });

type Props = PageProps<'/analysis'>;
const loadSearch = createLoader(analysisSearchParsers);

async function MineLoader({ searchParams }: Props) {
  const search = await loadSearch(searchParams);
  const view = await loadMyAreas(search, {
    readBusinesses: listMyBusinessesFromServer,
    readOverview: getMyAreasOverviewFromServer,
    readNational: getNationalAreasFromServer,
    readSummary: getAreaSummaryFromServer,
    readDistribution: getAreaDistributionFromServer,
    readRecord: getMyAreaRecordFromServer,
    readBoard: getWorkBoardFromServer
  });
  return <MineScreen view={view} />;
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function AnalysisMinePage(props: Props) {
  return (
    <Suspense fallback={<MineScreenSkeleton />}>
      <MineLoader {...props} />
    </Suspense>
  );
}
