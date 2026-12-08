/** @module 책임: 성적 route 오류에서 내부 정보를 숨기고, 화면과 같은 틀 위에서 다시 시도하게 한다. */
'use client';

import { ReadFailure } from '@/shared/ui/empty-state';

import { ReviewFrame } from './_components/review-frame';

export default function ReviewError({ reset }: { readonly reset: () => void }) {
  return (
    <ReviewFrame>
      <ReadFailure size='page' title='성적을 불러오지 못했어요.' onRetry={reset} />
    </ReviewFrame>
  );
}
