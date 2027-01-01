/** @module 책임: 자리 route 오류에서 내부 정보를 숨기고, 운영 메뉴는 그대로 둔 채 화면과 같은 틀 위에 오류 경계 한 모양을 그린다. */
'use client';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { RouteFailure } from '@/shared/ui/route-failure';

const TITLE_ID = 'seats-title-error';

export default function SeatsError({ retry }: { readonly retry: () => void }) {
  return (
    <PageFrame
      width='panels'
      labelledBy={TITLE_ID}
      slot='admin-seats'
      className='gap-5 pt-6 lg:pt-6'
    >
      <PageHeader id={TITLE_ID} title='자리' />
      <RouteFailure subject='자리 목록' retry={retry} />
    </PageFrame>
  );
}
