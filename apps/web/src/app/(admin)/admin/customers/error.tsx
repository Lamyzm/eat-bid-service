/** @module 책임: 고객 목록 route 오류에서 내부 정보를 숨기고, 운영 탭은 그대로 둔 채 화면과 같은 틀 위에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { RouteFailure } from '@/shared/ui/route-failure';

const TITLE_ID = 'customers-title-error';

export default function CustomersError({ retry }: { readonly retry: () => void }) {
  return (
    <PageFrame width='panels' labelledBy={TITLE_ID} slot='admin-customers' className='gap-4 pt-5'>
      <PageHeader id={TITLE_ID} title='고객' />
      <RouteFailure subject='고객 목록' retry={retry} />
    </PageFrame>
  );
}
