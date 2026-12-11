/** @module 책임: 검색 route 오류에서 내부 정보를 숨기고, 화면과 같은 틀 위에 오류 경계 한 모양을 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { SearchFrame } from './_components/search-frame';

export default function SearchError({ retry }: { readonly retry: () => void }) {
  return (
    <SearchFrame title='찾기'>
      <RouteFailure subject='검색 결과' retry={retry} />
    </SearchFrame>
  );
}
