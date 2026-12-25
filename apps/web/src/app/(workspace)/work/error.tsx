/** @module 책임: 넣을 공고 route 오류에서 내부 정보를 숨기고, 화면과 같은 머리와 판 틀 위에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { RouteFailure } from '@/shared/ui/route-failure';

import { NoticeHeaderRow } from './_components/notice-header-row';

export default function WorkError({ retry }: { readonly retry: () => void }) {
  return (
    <BoardScreen header={<NoticeHeaderRow />}>
      <RouteFailure subject='넣을 공고' retry={retry} />
    </BoardScreen>
  );
}
