/**
 * @module 책임: 지역 고르는 창이 쓰는 eaT 참가제한지역 목록을 읽어 읽는 중·실패·목록 셋 가운데 한 상태로 돌려주고, 시군구마다 붙일 시도
 * 이름 색인을 함께 만든다(#482). 화면은 이 상태만 보고 가른다(apps/web AGENTS "화면 상태").
 */
import { useQuery } from '@tanstack/react-query';

import { eligibilityAreaQueries, type EligibilityAreaGroup } from '@/api/eligibility-areas';

import { sidoIndex, type SidoIndex } from '../utils/present-area';

export type AreaCatalogState =
  | { readonly kind: 'reading' }
  | { readonly kind: 'failed'; readonly retry: () => void }
  | {
      readonly kind: 'ready';
      readonly groups: readonly EligibilityAreaGroup[];
      readonly index: SidoIndex;
    };

/** 창을 열기 전에는 묻지 않는다. 같은 목록을 판과 창이 함께 쓰므로 한 번 읽으면 캐시를 나눈다. */
export function useAreaCatalog(enabled: boolean): AreaCatalogState {
  const read = useQuery({ ...eligibilityAreaQueries.list(), enabled });
  if (read.isError) return { kind: 'failed', retry: () => void read.refetch() };
  if (read.data === undefined) return { kind: 'reading' };
  return { kind: 'ready', groups: read.data.groups, index: sidoIndex(read.data.groups) };
}
