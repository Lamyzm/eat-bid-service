/** @module 책임: 전화할 곳 route 오류에서 내부 정보를 숨기고 운영 메뉴를 그대로 둔 채 화면과 같은 틀 위에 다시 시도할 자리를 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { FirmsFrame } from './_components/firms-frame';

export default function CallListError({ retry }: { readonly retry: () => void }) {
  return (
    <FirmsFrame titleId='call-list-title-error'>
      <RouteFailure subject='전화할 곳' retry={retry} />
    </FirmsFrame>
  );
}
