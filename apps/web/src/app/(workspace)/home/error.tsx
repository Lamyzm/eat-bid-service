/** @module 책임: 홈 route 오류에서 내부 정보를 숨기고, 홈과 같은 화면 틀 안에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { RouteFailure } from '@/shared/ui/route-failure';

import { HomeHeaderRow } from './_components/home-header-row';

export default function HomeError({ retry }: { readonly retry: () => void }) {
  return (
    <BoardScreen header={<HomeHeaderRow />}>
      <RouteFailure subject='홈' retry={retry} />
    </BoardScreen>
  );
}
