/** @module 책임: 업체 찾기 route 오류에서 내부 정보를 숨기고 운영 메뉴를 그대로 둔 채 화면과 같은 틀 위에 다시 시도할 자리를 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { FirmsFrame } from '../_components/firms-frame';

export default function FirmFindError({ retry }: { readonly retry: () => void }) {
  return (
    <FirmsFrame titleId='firms-title-error'>
      <RouteFailure subject='업체 목록' retry={retry} />
    </FirmsFrame>
  );
}
