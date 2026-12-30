/** @module 책임: 그림과 표 가운데 무엇을 보일지 정한다. 고르지 않았으면 창 폭을 따르고, 그림이 설 폭이 없는 휴대폰은 표로 연다(PDR-0040). */
'use client';

import { useIsMobile } from '@/shared/lib/use-mobile';

import { useOpeningsSearch } from './use-openings-search';

export function usePane(): 'picture' | 'table' {
  const { search } = useOpeningsSearch();
  const narrow = useIsMobile();
  return search.view ?? (narrow ? 'table' : 'picture');
}
