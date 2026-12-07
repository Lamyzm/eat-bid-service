/** @module 책임: 결과 route 오류에서 내부 정보를 숨기고, 화면과 같은 틀 위에서 다시 시도하게 한다. */
'use client';

import { ReadFailure } from '@/shared/ui/empty-state';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

export default function ResultError({ reset }: { readonly reset: () => void }) {
  return (
    <PageFrame labelledBy='result-title' slot='result-screen'>
      <PageHeader id='result-title' title='결과' />
      <ReadFailure
        size='page'
        title='결과를 불러오지 못했어요.'
        description='잠시 뒤 다시 시도해 주세요.'
        onRetry={reset}
      />
    </PageFrame>
  );
}
