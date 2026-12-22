/**
 * @module 책임: 운영 업체 성적 route에서 주소의 업체 번호와 기간(달별 낙찰 3·6·12달)·다시 계산한 성적의 기간을 읽고, 업체 장부·같은
 * 번호 업체 검색·다시 계산한 성적 조회와 최근 본 업체를 Suspense 안에서 조립한다(#1176).
 */
import { systemClock } from '@eatbid/domain';
import { notFound } from 'next/navigation';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import {
  getOperatorFirmLedgerFromServer,
  getValueCheckScoreFromServer,
  listValueCheckTargetsFromServer,
  searchOperatorFirmsFromServer
} from '@/api/operator/server';
import { constructMetadata } from '@/shell/site/metadata';

import { FirmBrowseBar } from '../_browse/components/firm-browse-bar';
import { isSupplierPartyId } from '../_utils/supplier-party-id';
import { loadRecentFirmChips } from '../load-recent-firms';
import { ReviewScreen } from './_components/review-screen';
import { ReviewScreenSkeleton } from './_components/review-screen-skeleton';
import { reviewSearchParsers } from './_utils/review-search';
import { loadFirmReview } from './load-firm-review';

export const metadata = constructMetadata({ title: '성적' });

type Props = PageProps<'/admin/firms/[supplierPartyId]/review'>;
const loadSearch = createLoader(reviewSearchParsers);

async function ReviewLoader({ params, searchParams }: Props) {
  // 주소를 먼저 읽어야 prerender가 여기서 멈춘다. 장부 조회를 함께 띄우면 빌드 때 API origin을 읽다가 죽는다(/work와 같은 순서).
  const { supplierPartyId } = await params;
  if (!isSupplierPartyId(supplierPartyId)) notFound();
  const search = await loadSearch(searchParams);
  // 운영 화면이라 운영자만 들어온다(운영 틀이 먼저 가리고, 서버 guard가 권위다). 그래서 운영자 여부를 따로 묻지 않는다.
  const [view, recent] = await Promise.all([
    loadFirmReview({
      firmId: supplierPartyId,
      search,
      // 오늘(KST)은 요청 시각의 함수다. 컴포넌트 안에서 시계를 부르지 않고 여기서 한 번 정한다.
      today: systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate().toString(),
      readFirmLedger: getOperatorFirmLedgerFromServer,
      searchFirms: searchOperatorFirmsFromServer,
      listCheckTargets: listValueCheckTargetsFromServer,
      readCheckScore: getValueCheckScoreFromServer
    }),
    loadRecentFirmChips()
  ]);
  if (view.kind === 'not-found') notFound();
  return (
    <ReviewScreen
      view={view}
      tools={<FirmBrowseBar recent={recent} currentFirmId={supplierPartyId} screen='review' />}
    />
  );
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function ReviewPage(props: Props) {
  return (
    <Suspense fallback={<ReviewScreenSkeleton />}>
      <ReviewLoader {...props} />
    </Suspense>
  );
}
