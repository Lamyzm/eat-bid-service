/**
 * @module 책임: 심화 분석 route에서 주소의 기간·사업장·지역을 읽고, 등록 사업장·참가제한지역 목록·지역 분석 조회를 Suspense 안에서 조립한다.
 */
import { systemClock } from '@eatbid/domain';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import {
  getBusinessAreaAnalysisFromServer,
  listMyBusinessesFromServer
} from '@/api/account/server';
import { listEligibilityAreasFromServer } from '@/api/eligibility-areas/server';

import { AnalysisScreen } from './_components/analysis-screen';
import { AnalysisScreenSkeleton } from './_components/analysis-screen-skeleton';
import { analysisSearchParsers } from './_utils/analysis-search';
import { loadAnalysisPage } from './load-analysis-page';

type Props = PageProps<'/floor'>;
const loadSearch = createLoader(analysisSearchParsers);

async function AnalysisLoader({ searchParams }: Props) {
  const search = await loadSearch(searchParams);
  const view = await loadAnalysisPage({
    search,
    // 오늘(KST)은 요청 시각의 함수다. 컴포넌트 안에서 시계를 부르지 않고 여기서 한 번 정한다.
    today: systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate().toString(),
    readBusinesses: listMyBusinessesFromServer,
    readAreas: listEligibilityAreasFromServer,
    readAnalysis: getBusinessAreaAnalysisFromServer
  });
  return <AnalysisScreen view={view} />;
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function AnalysisPage(props: Props) {
  return (
    <Suspense fallback={<AnalysisScreenSkeleton />}>
      <AnalysisLoader {...props} />
    </Suspense>
  );
}
