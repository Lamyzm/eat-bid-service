/** @module 책임: 오늘 수집 탭 route 오류에서 내부 정보를 숨기고, 같은 틀과 탭 줄 아래에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { AnalysisHead } from '../_components/analysis-head';

export default function AnalysisTodayError({ retry }: { readonly retry: () => void }) {
  return (
    <>
      <AnalysisHead current='today' />
      <RouteFailure subject='오늘 수집' retry={retry} />
    </>
  );
}
