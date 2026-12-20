/**
 * @module 책임: 결과 `내 공고` route에서 주소 조건을 읽고, 첫 읽기(장부 첫 쪽·사업장)를 Suspense 안에서 실행해 브라우저 캐시로
 * 넘긴 뒤 화면을 조립한다.
 */
import { HydrationBoundary } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import {
  getCurrentSessionFromServer,
  getMyLedgerFromServer,
  listMyBusinessesFromServer,
  myBusinessesCacheKey,
  myResultsQueryKeys,
  type MyLedgerConditions
} from '@/api/account/server';
import { buildResultsRoute } from '@/routing/results';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';
import { constructMetadata } from '@/shell/site/metadata';

import { MineScreen } from './_mine/components/mine-screen';
import { MineScreenSkeleton } from './_mine/components/mine-skeleton';
import { landingMonthOf } from './_utils/landing-month';
import { scopeOfSession } from './_utils/results-scope';
import { ledgerConditionsOf, resultsSearchParsers } from './_utils/results-search';
import { loadMyResults, type MyResultsView } from './load-my-results';

export const metadata = constructMetadata({ title: '결과' });

type Props = PageProps<'/results'>;
const loadSearch = createLoader(resultsSearchParsers);

/** 장부는 쪽으로 펼치는 읽기라 첫 쪽을 펼친 꼴(`pages`·`pageParams`)로 넣는다. key는 조회를 소유한 query factory에서 온다. */
function firstPage(data: unknown) {
  return { pages: [data], pageParams: [null] };
}

function hydrationOf(
  view: MyResultsView,
  scope: PrivateWorkspaceScope | null,
  conditions: MyLedgerConditions
) {
  if (view.kind !== 'ready' || scope === null) return undefined;
  const { reads } = view;
  return dehydrateServerReads([
    {
      queryKey: myResultsQueryKeys.ledger(scope, conditions),
      data: firstPage({ kind: 'ledger', response: reads.ledger })
    },
    ...(reads.businesses === null
      ? []
      : [{ queryKey: myBusinessesCacheKey(scope), data: reads.businesses }])
  ]);
}

async function MineLoader({ searchParams }: Props) {
  const conditions = ledgerConditionsOf(await loadSearch(searchParams));
  // 장부는 이 화면에서 가장 오래 걸리는 조회다. 세션을 기다린 뒤 시작하면 첫 화면이 그만큼 늦는다.
  const page = loadMyResults({
    conditions,
    readLedger: getMyLedgerFromServer,
    readBusinesses: listMyBusinessesFromServer
  });
  const [view, session] = await Promise.all([page, getCurrentSessionFromServer()]);
  // 빈 이번 달 대신 넣은 공고가 있는 지난달을 첫 화면으로 연다(#1157). 주소에 달을 실어 브라우저 캐시 key와 달 칩이 그 달을 가리키게 한다.
  const landing = view.kind === 'ready' ? landingMonthOf(conditions, view.reads.ledger) : null;
  if (landing !== null) redirect(buildResultsRoute({ businessId: null, month: landing }));
  const scope = scopeOfSession(session);
  return (
    <NuqsAdapter>
      <HydrationBoundary state={hydrationOf(view, scope, conditions)}>
        <MineScreen view={view} scope={scope} />
      </HydrationBoundary>
    </NuqsAdapter>
  );
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
// 첫 읽기 뼈대는 이 Suspense 하나가 맡고 `results/loading.tsx`는 두지 않는다. 그 파일은 `results/others`까지 감싸 다른 공고 탭으로 갈
// 때도 짧은 내 공고 뼈대를 먼저 띄웠고, 다른 공고 뼈대로 다시 바뀌며 바닥글이 들어왔다 나갔다(CLS 0.14, #1151).
export default function MyResultsPage(props: Props) {
  return (
    <Suspense fallback={<MineScreenSkeleton />}>
      <MineLoader {...props} />
    </Suspense>
  );
}
