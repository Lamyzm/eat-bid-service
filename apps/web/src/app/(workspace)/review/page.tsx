/**
 * @module 책임: 성적 route에서 주소의 기간(달별 낙찰 3·6·12달)·사업장·둘러볼 업체를 읽고, 등록 사업장과 사업장별 공고 장부 조회(운영자면
 * 업체 막대와 업체 장부·다시 계산한 성적 조회까지)를 Suspense 안에서 조립한다.
 */
import { systemClock } from '@eatbid/domain';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import {
  getBusinessAuctionLedgerFromServer,
  getCurrentSessionFromServer,
  listMyBusinessesFromServer,
  type CurrentSessionRead
} from '@/api/account/server';
import {
  getOperatorFirmLedgerFromServer,
  getValueCheckScoreFromServer,
  listValueCheckTargetsFromServer,
  listOperatorRecentFirmsFromServer,
  searchOperatorFirmsFromServer
} from '@/api/operator/server';
import { FirmBar, presentFirmChip, type FirmChip } from '@/capabilities/operator-firm-browse';
import { withReplayValue } from '@/entities/auction-ledger/utils/replay-values';

import { ReviewScreen } from './_components/review-screen';
import { ReviewScreenSkeleton } from './_components/review-screen-skeleton';
import { reviewSearchParsers } from './_utils/review-search';
import { loadReviewPage } from './load-review-page';
import { constructMetadata } from '@/shell/site/metadata';

export const metadata = constructMetadata({ title: '성적' });

type Props = PageProps<'/review'>;
const loadSearch = createLoader(reviewSearchParsers);

/** 세션을 읽지 못했거나 표시가 없으면 운영자가 아니라고 읽는다. 막대가 늦게 나타나는 편이 잘못 보이는 것보다 낫다. */
function isOperator(read: CurrentSessionRead): boolean {
  return (
    read.kind === 'session' && read.response.state === 'active' && read.response.operator === true
  );
}

/** 최근 본 업체를 못 읽으면 칩 없이 막대만 둔다. 칩은 다시 찾는 편의라 화면 전체를 실패로 만들지 않는다. */
async function readRecentChips(): Promise<readonly FirmChip[]> {
  const read = await listOperatorRecentFirmsFromServer().catch(() => null);
  return read?.kind === 'firms' ? read.response.firms.map(presentFirmChip) : [];
}

async function ReviewLoader({ searchParams }: Props) {
  // 주소를 먼저 읽어야 prerender가 여기서 멈춘다. 세션 조회를 함께 띄우면 빌드 때 API origin을 읽다가 죽는다(/work와 같은 순서).
  const search = await loadSearch(searchParams);
  const operator = isOperator(await getCurrentSessionFromServer());
  const [view, recent] = await Promise.all([
    loadReviewPage({
      search,
      // 오늘(KST)은 요청 시각의 함수다. 컴포넌트 안에서 시계를 부르지 않고 여기서 한 번 정한다.
      today: systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate().toString(),
      readBusinesses: listMyBusinessesFromServer,
      // `eatbid 값이었다면`은 지금 방식으로 지난 공고를 다시 계산한 값이다(PDR-0034, 12-20 사장님 확정). 이용권과 상관없이 보이며
      // 그때 화면에 보인 값만 세지 않는다. report는 월별 보고의 낙찰방식(#1147)을 더한다.
      readLedger: async (input) => {
        const read = await getBusinessAuctionLedgerFromServer({
          ...input,
          includeReport: true,
          includeReplay: true
        });
        return read.kind !== 'ledger'
          ? read
          : {
              ...read,
              response: { ...read.response, rows: read.response.rows.map(withReplayValue) }
            };
      },
      // 운영자가 아니면 업체 조회를 보내지 않는다. 권한의 권위는 서버 guard다.
      operator: operator
        ? {
            readFirmLedger: getOperatorFirmLedgerFromServer,
            searchFirms: searchOperatorFirmsFromServer,
            listCheckTargets: listValueCheckTargetsFromServer,
            readCheckScore: getValueCheckScoreFromServer
          }
        : null
    }),
    operator ? readRecentChips() : Promise.resolve([])
  ]);
  return (
    <NuqsAdapter>
      <ReviewScreen view={view} tools={operator ? <FirmBar recent={recent} /> : null} />
    </NuqsAdapter>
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
