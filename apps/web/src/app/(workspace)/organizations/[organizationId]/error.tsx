/** @module 책임: 학교 route 오류에서 내부 정보를 숨기고, 화면과 같은 틀 위에서 다시 시도하게 한다. */
'use client';

import { ReadFailure } from '@/shared/ui/empty-state';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';

export default function SchoolError({ reset }: { readonly reset: () => void }) {
  return (
    <PageFrame labelledBy='school-title' slot='school-screen'>
      <PageHeader id='school-title' title='학교' />
      <ReadFailure size='page' title='학교를 불러오지 못했어요.' onRetry={reset} />
    </PageFrame>
  );
}
