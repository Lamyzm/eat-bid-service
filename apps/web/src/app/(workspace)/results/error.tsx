/** @module 책임: 결과 `내 공고` route 오류에서 내부 정보를 숨기고, 판(탭 줄 머리) 안에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { ResultsBoard } from './_components/results-board';

export default function MyResultsError({ retry }: { readonly retry: () => void }) {
  return (
    <ResultsBoard label='내 공고'>
      <RouteFailure subject='결과' retry={retry} />
    </ResultsBoard>
  );
}
