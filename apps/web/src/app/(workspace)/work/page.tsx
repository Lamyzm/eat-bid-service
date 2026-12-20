/**
 * @module 책임: 넣을 공고 route에서 주소의 조건·둘러볼 업체를 읽고, 첫 읽기를 Suspense 안에서 실행해 브라우저 캐시로 넘긴 뒤 화면을 조립한다.
 */
import { HydrationBoundary } from '@tanstack/react-query';
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import type { PrivateWorkspaceScope } from '@/api/account';
import {
  getCurrentSessionFromServer,
  getMyBidBoardFromServer,
  getWorkBoardFromServer,
  getWorkFacetsFromServer,
  listMyBusinessesFromServer,
  myBusinessesCacheKey,
  workBoardQueryKeys,
  type CurrentSessionRead
} from '@/api/account/server';
import { listOperatorRecentFirmsFromServer } from '@/api/operator/server';
import { PassMissingLine, readPassMissing } from '@/capabilities/account/server';
import {
  FirmBar,
  firmSearchParsers,
  presentFirmChip,
  type FirmChip
} from '@/capabilities/operator-firm-browse';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';
import { constructMetadata } from '@/shell/site/metadata';

import { WorkScreen } from './_components/work-screen';
import { WorkScreenSkeleton } from './_components/work-screen-skeleton';
import { conditionsOf, workSearchParsers } from './_utils/work-search';
import { loadWorkPage, type WorkView } from './load-work-page';

export const metadata = constructMetadata({ title: '넣을 공고' });

type Props = PageProps<'/work'>;
const loadSearch = createLoader({ ...firmSearchParsers, ...workSearchParsers });

/** 세션을 읽지 못했거나 옛 server라 표시가 없으면 운영자가 아니라고 읽는다. 막대가 늦게 나타나는 편이 잘못 보이는 것보다 낫다. */
function isOperator(read: CurrentSessionRead): boolean {
  return (
    read.kind === 'session' && read.response.state === 'active' && read.response.operator === true
  );
}

function scopeOf(read: CurrentSessionRead): PrivateWorkspaceScope | null {
  if (read.kind !== 'session' || read.response.state !== 'active') return null;
  return {
    principalId: read.response.principalId,
    workspaceId: read.response.workspace.workspaceId
  };
}

/** 최근 본 업체를 못 읽으면 칩 없이 막대만 둔다. 칩은 다시 찾는 편의라 화면 전체를 실패로 만들지 않는다. */
async function readRecentChips(): Promise<readonly FirmChip[]> {
  const read = await listOperatorRecentFirmsFromServer().catch(() => null);
  return read?.kind === 'firms' ? read.response.firms.map(presentFirmChip) : [];
}

/**
 * 첫 읽기를 브라우저 캐시의 같은 key에 넣는다. key는 조회를 소유한 query factory에서 온다 — 여기서 새로 적으면 브라우저가 같은 조건을 한 번
 * 더 읽는다.
 */
function hydrationOf(
  view: WorkView,
  scope: PrivateWorkspaceScope | null,
  conditions: ReturnType<typeof conditionsOf>
) {
  if (view.kind !== 'ready' || scope === null) return undefined;
  const { reads } = view;
  return dehydrateServerReads([
    {
      queryKey: workBoardQueryKeys.board(scope, conditions),
      data: { kind: 'board', response: reads.board }
    },
    ...(reads.facets === null
      ? []
      : [
          {
            queryKey: workBoardQueryKeys.facets(scope, conditions),
            data: { kind: 'facets', response: reads.facets }
          }
        ]),
    ...(reads.businesses === null
      ? []
      : [{ queryKey: myBusinessesCacheKey(scope), data: reads.businesses }])
  ]);
}

async function WorkLoader({ searchParams }: Props) {
  const search = await loadSearch(searchParams);
  const conditions = conditionsOf(search);
  // 목록은 이 화면에서 가장 오래 걸리는 조회이고 운영자 판정에 매이지 않는다. 세션을 기다린 뒤 시작하면 첫 화면이 그만큼 늦는다.
  const page = loadWorkPage({
    firm: search.firm,
    conditions,
    readBoard: getWorkBoardFromServer,
    readFacets: getWorkFacetsFromServer,
    readBusinesses: listMyBusinessesFromServer,
    readBrowse: (firm) => getMyBidBoardFromServer({ firm })
  });
  const session = await getCurrentSessionFromServer();
  const operator = isOperator(session);
  const scope = scopeOf(session);
  const [view, recent, noPass] = await Promise.all([
    page,
    operator ? readRecentChips() : Promise.resolve([]),
    readPassMissing()
  ]);
  return (
    <NuqsAdapter>
      <HydrationBoundary state={hydrationOf(view, scope, conditions)}>
        <WorkScreen
          view={view}
          scope={scope}
          tools={operator ? <FirmBar recent={recent} /> : null}
          passLine={noPass ? <PassMissingLine /> : null}
        />
      </HydrationBoundary>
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
