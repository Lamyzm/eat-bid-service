/** @module 책임: 값 배정 route 오류에서 내부 정보를 숨기고 운영 메뉴를 그대로 둔 채 화면과 같은 틀 위에 다시 시도할 자리를 그린다. */
'use client';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { RouteFailure } from '@/shared/ui/route-failure';

const TITLE_ID = 'value-orders-title-error';

export default function ValueOrdersError({ retry }: { readonly retry: () => void }) {
  return (
    <PageFrame width='flow' labelledBy={TITLE_ID} slot='admin-value-orders' className='gap-5 pt-5'>
      <PageHeader id={TITLE_ID} title='값 배정' />
      <RouteFailure subject='값 배정 기록' retry={retry} />
    </PageFrame>
  );
}
