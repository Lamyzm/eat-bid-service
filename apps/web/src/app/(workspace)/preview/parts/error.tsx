/** @module 책임: 부품 미리보기 route 오류에서 내부 정보를 숨기고, 화면과 같은 틀 위에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { RouteFailure } from '@/shared/ui/route-failure';

export default function PartsPreviewError({ retry }: { readonly retry: () => void }) {
  return (
    <PageFrame labelledBy='parts-preview-title' width='panels' slot='parts-preview'>
      <PageHeader id='parts-preview-title' title='공용 부품 미리보기' />
      <RouteFailure subject='부품 미리보기' retry={retry} />
    </PageFrame>
  );
}
