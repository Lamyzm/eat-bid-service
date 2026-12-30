/**
 * @module 책임: 고객 한 명의 사업장 지역 응답을 읽어 읽는 중·실패·지역 셋 가운데 한 상태로 돌려준다(#482). 사업장 칸과 고른 사업장 판이 같은 캐시를
 * 나눈다. 지역 이름에 붙일 시도는 지역 목록에서 오고, 그 목록을 못 읽으면 시도 없이 라벨 그대로 부른다 — 시도는 덧붙임이라 그 실패로 지역
 * 전체를 실패로 그리지 않는다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { operatorQueries } from '@/api/operator';

import type { BusinessAreasState, SidoIndex } from '../utils/present-area';
import { useAreaCatalog } from './use-area-catalog';

const NO_SIDO: SidoIndex = new Map();

export function useBusinessAreas(workspaceId: string): BusinessAreasState {
  const read = useQuery(operatorQueries.customerBusinessAreas(workspaceId));
  const catalog = useAreaCatalog(true);
  const retry = () => void read.refetch();
  // 다시 읽다 실패해도 읽어 둔 지역은 그대로 보인다. 지우면 방금 저장한 지역까지 실패로 바뀐다.
  if (read.data === undefined)
    return read.isError ? { kind: 'failed', retry } : { kind: 'reading' };
  return {
    kind: 'ready',
    areas: new Map(read.data.businesses.map((area) => [area.registeredBusinessId, area])),
    index: catalog.kind === 'ready' ? catalog.index : NO_SIDO,
    retry
  };
}
