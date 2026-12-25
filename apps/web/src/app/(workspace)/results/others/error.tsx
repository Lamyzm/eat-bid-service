/** @module 책임: 결과 `내 지역 최근 30일 낙찰` route 오류를 판(탭 줄 머리) 안에 오류 경계 한 모양으로 그린다. */
'use client';

import { RouteFailure } from '@/shared/ui/route-failure';

import { ResultsBoard } from '../_components/results-board';

export default function AreaAwardsError({ retry }: { readonly retry: () => void }) {
  return (
    <ResultsBoard label='내 지역 최근 30일 낙찰'>
      <RouteFailure subject='내 지역 최근 30일 낙찰' retry={retry} />
    </ResultsBoard>
  );
}
