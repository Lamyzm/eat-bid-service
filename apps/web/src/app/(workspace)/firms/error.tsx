/** @module 책임: 업체 찾기 route 오류에서 내부 정보를 숨기고, 화면과 같은 틀 위에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { FirmsFrame, FirmsTitle } from './_components/firms-frame';

export default function FirmSearchError({ retry }: { readonly retry: () => void }) {
  return (
    <FirmsFrame width='flow' slot='firm-search-screen' heading={<FirmsTitle>업체 찾기</FirmsTitle>}>
      <RouteFailure subject='업체' retry={retry} />
    </FirmsFrame>
  );
}
