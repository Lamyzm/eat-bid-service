/**
 * @module 책임: 성적 route에서 주소의 기간(달별 낙찰 3·6·12달)을 읽고, 등록 사업장과 사업장별 공고 장부 조회를 Suspense 안에서 조립한다.
 */
import { systemClock } from '@eatbid/domain';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import {
  getBusinessAuctionLedgerFromServer,
  listMyBusinessesFromServer
} from '@/api/account/server';

import { ReviewScreen } from './_components/review-screen';
import { ReviewScreenSkeleton } from './_components/review-screen-skeleton';
import { reviewSearchParsers } from './_utils/review-search';
import { loadReviewPage } from './load-review-page';

type Props = PageProps<'/review'>;
const loadSearch = createLoader(reviewSearchParsers);

async function ReviewLoader({ searchParams }: Props) {
  const search = await loadSearch(searchParams);
  const view = await loadReviewPage({
    search,
    // 오늘(KST)은 요청 시각의 함수다. 컴포넌트 안에서 시계를 부르지 않고 여기서 한 번 정한다.
    today: systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate().toString(),
    readBusinesses: listMyBusinessesFromServer,
    // 성적 화면만 이용권 전 달을 그리므로 여기서만 그 값을 함께 받는다(#394).
    readLedger: (input) => getBusinessAuctionLedgerFromServer({ ...input, includeBeforePass: true })
  });
  return <ReviewScreen view={view} />;
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function ReviewPage(props: Props) {
  return (
    <Suspense fallback={<ReviewScreenSkeleton />}>
      <ReviewLoader {...props} />
    </Suspense>
  );
}
