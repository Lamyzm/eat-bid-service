/**
 * @module 책임: 결과 route에서 주소의 기간·누른 칸을 읽고, 등록 사업장과 사업장별 공고 장부 조회를 Suspense 안에서 조립한다.
 */
import { systemClock } from '@eatbid/domain';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import {
  getBusinessAuctionLedgerFromServer,
  listMyBusinessesFromServer
} from '@/api/account/server';

import { ResultScreen } from './_components/result-screen';
import { ResultScreenSkeleton } from './_components/result-screen-skeleton';
import { resultSearchParsers } from './_utils/result-search';
import { loadResultPage } from './load-result-page';
import { constructMetadata } from '@/shell/site/metadata';

export const metadata = constructMetadata({ title: '결과' });

type Props = PageProps<'/today'>;
const loadSearch = createLoader(resultSearchParsers);

async function ResultLoader({ searchParams }: Props) {
  const search = await loadSearch(searchParams);
  const view = await loadResultPage({
    search,
    // 오늘(KST)은 요청 시각의 함수다. 컴포넌트 안에서 시계를 부르지 않고 여기서 한 번 정한다.
    today: systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate().toString(),
    readBusinesses: listMyBusinessesFromServer,
    readLedger: getBusinessAuctionLedgerFromServer
  });
  return <ResultScreen view={view} />;
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function ResultPage(props: Props) {
  return (
    <Suspense fallback={<ResultScreenSkeleton />}>
      <ResultLoader {...props} />
    </Suspense>
  );
}
