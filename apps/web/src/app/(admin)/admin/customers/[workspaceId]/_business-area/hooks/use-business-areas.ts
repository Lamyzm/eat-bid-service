/**
 * @module 책임: 고객 한 명의 사업장 지역 응답을 읽어 읽는 중·실패·지역 셋 가운데 한 상태로 돌려준다(#482). 사업장 칸과 고른 사업장 판이 같은 캐시를
 * 나눈다. 지역 이름에 붙일 시도는 지역 목록에서 오고, 그 목록을 못 읽으면 시도 없이 라벨 그대로 부른다 — 시도는 덧붙임이라 그 실패로 지역
 * 전체를 실패로 그리지 않는다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { operatorQueries, type OperatorBusinessArea } from '@/api/operator';

import type { SidoIndex } from '../utils/present-area';
import { useAreaCatalog } from './use-area-catalog';

export type BusinessAreasState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | {
      readonly kind: 'ready';
      /** 등록한 사업장 번호로 찾는다. 지역을 읽은 뒤 등록한 사업장은 없다. */
      readonly areas: ReadonlyMap<string, OperatorBusinessArea>;
      readonly index: SidoIndex;
      readonly retry: () => void;
    };

const NO_SIDO: SidoIndex = new Map();

export function useBusinessAreas(workspaceId: string): BusinessAreasState {
  const read = useQuery(operatorQueries.customerBusinessAreas(workspaceId));
  const catalog = useAreaCatalog(true);
  const retry = () => void read.refetch();
  if (read.isError) return { kind: 'failed', retry };
  if (read.data === undefined) return { kind: 'reading' };
  return {
    kind: 'ready',
    areas: new Map(read.data.businesses.map((area) => [area.registeredBusinessId, area])),
    index: catalog.kind === 'ready' ? catalog.index : NO_SIDO,
    retry
  };
}
