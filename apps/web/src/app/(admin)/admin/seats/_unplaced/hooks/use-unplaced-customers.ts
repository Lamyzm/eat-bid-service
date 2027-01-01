/**
 * @module 책임: 이용 중인데 맡은 지역이 없는 고객을 읽는 중·실패·읽음 셋 가운데 한 상태로 돌려준다(#1600). 첫 화면은 서버가 읽은 답을 쓰고, 자리에 넣거나
 * 빼면 고객 갈래가 통째로 무효화되어 다시 읽는다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { operatorQueries, type OperatorCustomerListRead } from '@/api/operator';

import { UNPLACED_QUERY, presentUnplaced, type UnplacedCustomers } from '../utils/present-unplaced';

export type UnplacedState =
  | { readonly kind: 'reading' }
  /** `retrying`이면 다시 읽는 중이다. 단추를 남겨 두어 누른 사람이 초점을 잃지 않는다. */
  | { readonly kind: 'failed'; readonly retrying: boolean; readonly retry: () => void }
  | ({ readonly kind: 'read' } & UnplacedCustomers);

/** `initial`이 null이면 서버가 읽지 못한 것이다. 브라우저가 곧바로 다시 읽는다. */
export function useUnplacedCustomers(initial: OperatorCustomerListRead | null): UnplacedState {
  const query = useQuery({
    ...operatorQueries.customerList(UNPLACED_QUERY),
    initialData: initial ?? undefined
  });
  // 읽은 적이 있는데 자료가 없으면 실패한 뒤 다시 읽는 중이다. 라이브러리는 이때 실패를 지우고 처음 읽는 것으로 되돌린다.
  const rereading = query.isPending && query.isFetched;
  // 다시 읽다 실패한 옛 이름을 남기지 않는다. 방금 자리에 넣은 고객이 아직 없다고 나온다.
  if (query.isError || rereading || query.data?.kind === 'forbidden') {
    return { kind: 'failed', retrying: query.isFetching, retry: () => void query.refetch() };
  }
  if (query.data === undefined) return { kind: 'reading' };
  return { kind: 'read', ...presentUnplaced(query.data.response) };
}
