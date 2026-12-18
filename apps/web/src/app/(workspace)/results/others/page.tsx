/**
 * @module 책임: 결과 `내 지역 다른 공고` route에서 고른 사업장을 읽고, 첫 읽기를 Suspense 안에서 실행해 브라우저 캐시로 넘긴 뒤 화면을
 * 조립한다.
 */
import { HydrationBoundary } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import {
  getCurrentSessionFromServer,
  listMyAreaAwardsFromServer,
  listMyBusinessesFromServer,
  myBusinessesCacheKey,
  myResultsQueryKeys
} from '@/api/account/server';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';
import { constructMetadata } from '@/shell/site/metadata';

import { OthersScreen } from './_awards/components/others-screen';
import { OthersScreenSkeleton } from './_awards/components/others-skeleton';
import { scopeOfSession } from '../_utils/results-scope';
import { businessIdsOf, resultsSearchParsers, searchTextOf } from '../_utils/results-search';
import { loadAreaAwards, type AreaAwardsPageView } from './load-area-awards';

export const metadata = constructMetadata({ title: '내 지역 다른 공고' });

type Props = PageProps<'/results/others'>;
const loadSearch = createLoader(resultsSearchParsers);

function hydrationOf(
  view: AreaAwardsPageView,
  scope: PrivateWorkspaceScope | null,
  businessIds: readonly string[],
  q: string | null
) {
  if (view.kind !== 'ready' || scope === null) return undefined;
  return dehydrateServerReads([
    {
      queryKey: myResultsQueryKeys.awards(scope, businessIds, q),
      data: { pages: [{ kind: 'awards', response: view.awards }], pageParams: [null] }
    },
    ...(view.businesses === null
      ? []
      : [{ queryKey: myBusinessesCacheKey(scope), data: view.businesses }])
  ]);
}

async function OthersLoader({ searchParams }: Props) {
  const search = await loadSearch(searchParams);
  const businessIds = businessIdsOf(search);
  const q = searchTextOf(search);
  const page = loadAreaAwards({
    businessIds,
    q,
    readAwards: listMyAreaAwardsFromServer,
    readBusinesses: listMyBusinessesFromServer
  });
  const [view, session] = await Promise.all([page, getCurrentSessionFromServer()]);
  const scope = scopeOfSession(session);
  return (
    <NuqsAdapter>
      <HydrationBoundary state={hydrationOf(view, scope, businessIds, q)}>
        <OthersScreen view={view} scope={scope} />
      </HydrationBoundary>
    </NuqsAdapter>
  );
}

export default function AreaAwardsPage(props: Props) {
  return (
    <Suspense fallback={<OthersScreenSkeleton />}>
      <OthersLoader {...props} />
    </Suspense>
  );
}
