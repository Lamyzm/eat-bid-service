/**
 * @module 책임: 부품 미리보기 화면들이 함께 읽는 주소 값 — 사업장 수·상태·긴 이름과 세 화면이 함께 쓰는 고른 사업장(`biz`) — 을 읽어 표본 사업장
 * 목록과 고른 사업장으로 바꿔 돌려준다(#1177).
 */
'use client';

import { useQueryState } from 'nuqs';

import { BUSINESS_IDS_SEARCH_KEY, businessIdsParser } from '@/shared/lib/business-ids-search';

import { previewBusinesses } from '../_utils/preview-samples';
import { previewSearchParsers } from '../_utils/preview-search';

export function usePreviewSearch() {
  const [count] = useQueryState('nf', previewSearchParsers.nf);
  const [state] = useQueryState('state', previewSearchParsers.state);
  const [long] = useQueryState('long', previewSearchParsers.long);
  const [fig] = useQueryState('fig', previewSearchParsers.fig);
  const [tile] = useQueryState('tile', previewSearchParsers.tile);
  const [picked, setPicked] = useQueryState(
    BUSINESS_IDS_SEARCH_KEY,
    businessIdsParser.withDefault([]).withOptions({ history: 'replace' })
  );
  const businesses = previewBusinesses(count, long === '1');
  const known = picked.filter((id) => businesses.some((business) => business.businessId === id));
  // 고른 값이 없으면 전체 사업장이다(PDR-0035 결정 2). 고른 차례를 지켜 돌려준다.
  const pickedBusinesses =
    known.length === 0
      ? businesses
      : known.flatMap((id) => businesses.filter((business) => business.businessId === id));
  return {
    state,
    long: long === '1',
    figure: fig === '1',
    tile,
    businesses,
    known,
    pickedBusinesses,
    pick: (next: readonly string[]) => void setPicked(next.length === 0 ? null : [...next])
  };
}
