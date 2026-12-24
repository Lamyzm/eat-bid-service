/** @module 책임: 공고 상세 오류에서 내부 정보를 숨기고, 화면과 같은 머리 줄 아래에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { RouteFailure } from '@/shared/ui/route-failure';

import { AuctionHeaderRow } from './_components/auction-header-row';

export default function AuctionError({ retry }: { readonly retry: () => void }) {
  return (
    <BoardScreen header={<AuctionHeaderRow title='공고' />}>
      <RouteFailure subject='공고' retry={retry} />
    </BoardScreen>
  );
}
