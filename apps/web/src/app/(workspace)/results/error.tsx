/** @module 책임: 결과 route 오류에서 내부 정보를 숨기고, 결과와 같은 화면 틀 안에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { RouteFailure } from '@/shared/ui/route-failure';

import { BoardHeaderRow } from './_components/board-header-row';

export default function ResultsError({ retry }: { readonly retry: () => void }) {
  return (
    <BoardScreen header={<BoardHeaderRow />}>
      <RouteFailure subject='결과' retry={retry} />
    </BoardScreen>
  );
}
