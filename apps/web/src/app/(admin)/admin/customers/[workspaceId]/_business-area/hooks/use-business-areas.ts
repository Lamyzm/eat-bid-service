/**
 * @module 책임: 고객 한 명의 사업장 지역 응답을 읽어 읽는 중·실패·줄 목록 셋 가운데 한 상태로 돌려준다(#482). 줄은 위 `사업장` 표와 같은
 * 순서·같은 이름이어야 운영자가 두 판의 줄을 맞춰 읽는다. 지역 이름에 붙일 시도는 지역 목록에서 오고, 그 목록을 못 읽으면 시도 없이
 * 라벨 그대로 부른다 — 시도는 덧붙임이라 그 실패로 판 전체를 실패로 그리지 않는다.
 */
import { useQuery } from '@tanstack/react-query';

import {
  operatorQueries,
  type OperatorBusinessArea,
  type OperatorCustomerBusiness
} from '@/api/operator';
import { businessNumberText } from '@/app/(admin)/admin/customers/_utils/present-customer';

import type { SidoIndex } from '../utils/present-area';
import { useAreaCatalog } from './use-area-catalog';

export interface BusinessAreaRow {
  readonly area: OperatorBusinessArea;
  readonly name: string;
}

export type BusinessAreasState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | {
      readonly kind: 'ready';
      readonly rows: readonly BusinessAreaRow[];
      readonly index: SidoIndex;
    };

const NO_SIDO: SidoIndex = new Map();

export function useBusinessAreas(
  workspaceId: string,
  businesses: readonly OperatorCustomerBusiness[]
): BusinessAreasState {
  const read = useQuery(operatorQueries.customerBusinessAreas(workspaceId));
  const catalog = useAreaCatalog(true);
  if (read.isError) return { kind: 'failed', retry: () => void read.refetch() };
  if (read.data === undefined) return { kind: 'reading' };
  const areas = new Map(read.data.businesses.map((area) => [area.registeredBusinessId, area]));
  const rows = businesses.flatMap((business): BusinessAreaRow[] => {
    const area = areas.get(business.registeredBusinessId);
    if (area === undefined) return [];
    areas.delete(business.registeredBusinessId);
    return [{ area, name: business.label ?? businessNumberText(business.businessNumber) }];
  });
  // 고객 응답을 읽은 뒤 등록된 사업장은 위 표에 아직 없다. 이름은 모르지만 줄을 빼면 그 사업장의 지역을 정할 길이 없다.
  for (const area of areas.values()) rows.push({ area, name: '새 사업장' });
  return { kind: 'ready', rows, index: catalog.kind === 'ready' ? catalog.index : NO_SIDO };
}
