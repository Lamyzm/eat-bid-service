/** @module 책임: 공고 상세 오류에서 내부 정보를 숨기고, 화면과 같은 틀 위에서 다시 시도하게 한다. */
'use client';

import { ReadFailure } from '@/shared/ui/empty-state';

import { DetailFrame } from './_components/detail-frame';

export default function AuctionError({ reset }: { readonly reset: () => void }) {
  return (
    <DetailFrame title='공고를 불러오지 못했어요'>
      <ReadFailure size='page' title='잠시 뒤 다시 시도해 주세요.' onRetry={reset} />
    </DetailFrame>
  );
}
