/** @module 책임: 수집 모드 상세 route 오류에서 내부 정보를 숨기고, 운영 탭은 그대로 둔 채 화면과 같은 틀 위에 오류 경계 한 모양을 그린다. */
'use client';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { RouteFailure } from '@/shared/ui/route-failure';

const TITLE_ID = 'collection-source-title-error';

export default function CollectionSourceError({ retry }: { readonly retry: () => void }) {
  return (
    <PageFrame
      width='wide'
      labelledBy={TITLE_ID}
      slot='admin-collection-source'
      className='gap-4 pt-5'
    >
      <PageHeader id={TITLE_ID} title='수집' />
      <RouteFailure subject='수집 현황' retry={retry} />
    </PageFrame>
  );
}
