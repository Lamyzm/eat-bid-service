/**
 * @module 책임: 접은 칸에 설 공고의 첫 쪽을 서버가 읽어 브라우저 캐시로 넘긴다. 홈의 숫자를 기다리게 하지 않게 이 부품만 늦게 흘려보낸다(`page.tsx`의 `Suspense`).
 */
import { HydrationBoundary } from '@tanstack/react-query';
import type { MyHomeV2Response } from '@eatbid/contracts/api/v2/me';

import type { PrivateWorkspaceScope } from '@/api/account';
import { listResultAuctionsFromServer, resultBoardQueryKeys } from '@/api/account/server';
import { dehydrateServerReads } from '@/shell/providers/server-hydration';

import type { CompareGroupKey } from '../utils/compare-groups';
import { compareList, compareScope } from '../utils/compare-list';
import { missedView } from '../utils/present-missed';
import { CompareList } from './compare-list';

/** 못 읽었으면 비워 두어 브라우저가 다시 부르고, 그래도 실패하면 그 자리가 말한다. */
async function firstPage(
  owner: PrivateWorkspaceScope,
  businessIds: readonly string[],
  home: MyHomeV2Response,
  group: CompareGroupKey
) {
  const view = missedView(home);
  if (view.kind !== 'counted') return undefined;
  const scope = compareScope(businessIds, view.wins);
  const list = compareList(group);
  const read = await listResultAuctionsFromServer(scope, list.filter).catch(() => null);
  if (read === null) return undefined;
  return dehydrateServerReads([
    {
      queryKey: resultBoardQueryKeys.auctions(owner, scope, list),
      data: { pages: [read], pageParams: [null] }
    }
  ]);
}

export async function CompareListLoader({
  owner,
  businessIds,
  home,
  group
}: {
  readonly owner: PrivateWorkspaceScope;
  readonly businessIds: readonly string[];
  /** 홈 집계를 못 읽었으면 null이다. 칸이 그 실패를 말한다. */
  readonly home: MyHomeV2Response | null;
  readonly group: CompareGroupKey;
}) {
  return (
    <HydrationBoundary
      state={home === null ? undefined : await firstPage(owner, businessIds, home, group)}
    >
      <CompareList />
    </HydrationBoundary>
  );
}
