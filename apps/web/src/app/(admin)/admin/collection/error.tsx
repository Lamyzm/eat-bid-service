/**
 * @module 책임: 수집 관제 보드 route 오류에서 내부 정보를 숨기고, 운영 탭은 그대로 둔 채 화면과 같은 틀 위에 오류 경계 한 모양을 그린다.
 * 원장을 읽을 권한이 아직 없는 동안(ADR 0092 결정 6의 두 릴리스 사이) 서버가 내는 503도 여기로 온다.
 */
'use client';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { RouteFailure } from '@/shared/ui/route-failure';

const TITLE_ID = 'collection-title-error';

export default function CollectionError({ retry }: { readonly retry: () => void }) {
  return (
    <PageFrame width='wide' labelledBy={TITLE_ID} slot='admin-collection' className='gap-4 pt-5'>
      <PageHeader id={TITLE_ID} title='수집' />
      <RouteFailure subject='수집 현황' retry={retry} />
    </PageFrame>
  );
}
