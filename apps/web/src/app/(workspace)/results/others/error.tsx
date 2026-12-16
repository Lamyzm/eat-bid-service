/** @module 책임: 결과 `내 지역 다른 공고` route 오류를 layout의 틀·탭 줄 아래 오류 경계 한 모양으로 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

export default function AreaAwardsError({ retry }: { readonly retry: () => void }) {
  return <RouteFailure subject='내 지역 다른 공고' retry={retry} />;
}
