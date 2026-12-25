/**
 * @module 책임: 계정 자리(`use-account-session`)가 지금 보고 있는 세션 답을 캐시에서 꺼낸다. 세션을 새로 묻지 않는다. 묻고 계정 전환을 처리하는 주인은 계정 자리
 * 하나이고, 답이 없거나 그 자리가 없는 화면이면 `undefined`다(#1326).
 */
import type { CurrentSessionV1Response } from '@eatbid/contracts/api/v1/session';
import { matchQuery, notifyManager, type QueryClient } from '@tanstack/react-query';

import { accountQueryKeys } from './queries';

export function watchedSession(client: QueryClient): CurrentSessionV1Response | undefined {
  const watched = client
    .getQueryCache()
    .findAll({ queryKey: accountQueryKeys.sessionRoot(), type: 'active' })
    .at(0);
  return watched && client.getQueryData<CurrentSessionV1Response>(watched.queryKey);
}

/**
 * 캐시는 화면을 그리는 도중에도 바뀌었다고 알린다. 그때 바로 다시 그리지 않게 TanStack Query의 화면 hook처럼 모아서 다음 차례에 알린다. 세션이 아닌 자료의 소식은
 * 거른다. 단추가 줄마다 하나씩 있는 목록에서는 다른 자료가 바뀔 때마다 줄의 수만큼 세션을 다시 찾게 된다.
 */
export function watchSession(client: QueryClient, changed: () => void): () => void {
  const tell = notifyManager.batchCalls(changed);
  const session = { queryKey: accountQueryKeys.sessionRoot() };
  return client.getQueryCache().subscribe(({ query }) => {
    if (matchQuery(session, query)) tell();
  });
}
