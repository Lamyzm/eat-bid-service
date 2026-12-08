/** @module 책임: 심화 분석 route 오류에서 내부 정보를 숨기고, 화면과 같은 틀 위에서 다시 시도하게 한다. */
'use client';

import { ReadFailure } from '@/shared/ui/empty-state';

import { AnalysisFrame } from './_components/analysis-frame';

export default function AnalysisError({ reset }: { readonly reset: () => void }) {
  return (
    <AnalysisFrame>
      <ReadFailure size='page' title='심화 분석을 불러오지 못했어요.' onRetry={reset} />
    </AnalysisFrame>
  );
}
