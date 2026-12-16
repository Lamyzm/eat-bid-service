/**
 * @module 책임: 심화 분석 전국 탭 route에서 주소의 기간을 읽고, 전국 지역 조회를 Suspense 안에서 조립한다.
 */
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import { getMyAreasOverviewFromServer } from '@/api/account/server';
import { getNationalAreasFromServer } from '@/api/analysis/server';
import { analysisSearchParsers } from '@/shared/lib/analysis-search';
import { constructMetadata } from '@/shell/site/metadata';

import { NationalScreen } from '../_national/components/national-screen';
import { NationalScreenSkeleton } from '../_national/components/national-screen-skeleton';
import { loadNational } from './load-national';

export const metadata = constructMetadata({ title: '심화 분석 · 전국' });

type Props = PageProps<'/analysis/national'>;
const loadSearch = createLoader({ period: analysisSearchParsers.period });

async function NationalLoader({ searchParams }: Props) {
  const { period } = await loadSearch(searchParams);
  return (
    <NationalScreen
      page={await loadNational(period, getNationalAreasFromServer, getMyAreasOverviewFromServer)}
    />
  );
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function AnalysisNationalPage(props: Props) {
  return (
    <Suspense fallback={<NationalScreenSkeleton />}>
      <NationalLoader {...props} />
    </Suspense>
  );
}
