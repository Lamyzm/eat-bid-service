/** @module 책임: 심화 분석 route 오류에서 내부 정보를 숨기고, 화면과 같은 틀 위에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { AnalysisFrame } from './_components/analysis-frame';

export default function AnalysisError({ retry }: { readonly retry: () => void }) {
  return (
    <AnalysisFrame>
      <RouteFailure subject='심화 분석' retry={retry} />
    </AnalysisFrame>
  );
}
