/** @module 책임: 지역 상세 route 오류에서 내부 정보를 숨기고, 심화 분석 틀 안에 오류 경계 한 덩이(끊김 또는 다시 시도)를 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

export default function AreaError({ retry }: { readonly retry: () => void }) {
  return <RouteFailure subject='이 지역 분석' retry={retry} />;
}
