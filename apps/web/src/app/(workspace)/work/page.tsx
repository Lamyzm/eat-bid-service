/**
 * @module 책임: 넣을 공고 route에서 주소의 둘러볼 업체를 읽고 공고 한 장·등록 사업장·운영자 최근 본 업체 조회를 Suspense 안에서
 * 조립한다.
 */
import { Suspense } from 'react';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';

import {
  getCurrentSessionFromServer,
  getMyBidBoardFromServer,
  listMyBusinessesFromServer,
  type CurrentSessionRead
} from '@/api/account/server';
import { listOperatorRecentFirmsFromServer } from '@/api/operator/server';
import {
  BrowseLineText,
  FirmBar,
  firmSearchParsers,
  presentFirmChip,
  type FirmChip
} from '@/capabilities/operator-firm-browse';
import { loadWorkPage } from './load-work-page';
import { WorkScreen } from './_components/work-screen';
import { WorkScreenSkeleton } from './_components/work-screen-skeleton';
import { constructMetadata } from '@/shell/site/metadata';

export const metadata = constructMetadata({ title: '넣을 공고' });

type Props = PageProps<'/work'>;
const loadSearch = createLoader(firmSearchParsers);

/** 세션을 읽지 못했거나 옛 server라 표시가 없으면 운영자가 아니라고 읽는다. 막대가 늦게 나타나는 편이 잘못 보이는 것보다 낫다. */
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

async function WorkLoader({ searchParams }: Props) {
  const search = await loadSearch(searchParams);
  // 공고 한 장은 이 화면에서 가장 오래 걸리는 조회이고 운영자 판정에 매이지 않는다. 세션을 기다린 뒤 시작하면 첫 화면이 그만큼 늦는다.
  const board = loadWorkPage({
    firm: search.firm,
    readBoard: (firm) => getMyBidBoardFromServer(firm === null ? {} : { firm }),
    readBusinesses: listMyBusinessesFromServer
  });
  const operator = isOperator(await getCurrentSessionFromServer());
  const [page, recent] = await Promise.all([
    board,
    operator ? readRecentChips() : Promise.resolve([])
  ]);
  return (
    <NuqsAdapter>
      <WorkScreen
        view={page.screen}
        tools={operator ? <FirmBar recent={recent} /> : null}
        line={page.browse === null ? null : <BrowseLineText line={page.browse} />}
        checkingSome={page.checkingSome}
      />
    </NuqsAdapter>
  );
}

export default function WorkPage(props: Props) {
  return (
    <Suspense fallback={<WorkScreenSkeleton />}>
      <WorkLoader {...props} />
    </Suspense>
  );
}
