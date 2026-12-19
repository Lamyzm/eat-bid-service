/**
 * @module 책임: 고른 지역의 지난 6달 낙찰 많은 업체를 읽어 판이 가를 `{ kind }` 하나(읽는 중·실패·목록)로 돌려준다. 첫 지역은 RSC가 같은
 * key로 넘긴 것이다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { areaPaneQueries, type AreaWinnersV1Response } from '@/api/analysis';

export type AreaWinnersRead =
  | { readonly kind: 'pending' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | { readonly kind: 'winners'; readonly rows: AreaWinnersV1Response['rows'] };

export function useAreaWinners(areaId: string): AreaWinnersRead {
  const query = useQuery(areaPaneQueries.winners(areaId));
  if (query.data !== undefined)
    // 없는 지역(404)은 칸 지도가 준 지역이라 생기지 않지만, 생기면 업체가 없는 것과 같게 빈 목록이다.
    return { kind: 'winners', rows: query.data.kind === 'ok' ? query.data.response.rows : [] };
  if (query.isError) return { kind: 'failed', retry: () => void query.refetch() };
  return { kind: 'pending' };
}
