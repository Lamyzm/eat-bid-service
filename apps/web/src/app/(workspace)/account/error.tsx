/** @module 책임: 내 계정 route 오류에서 내부 정보를 숨기고, 내 계정과 같은 화면 틀 안에 오류 경계 한 모양(끊김 또는 다시 시도)을 그린다. */
'use client';

import { BoardScreen } from '@/shared/ui/expand-board/board-layout';
import { RouteFailure } from '@/shared/ui/route-failure';

import { AccountHeader } from './_components/account-header';

export default function AccountError({ retry }: { readonly retry: () => void }) {
  return (
    <BoardScreen header={<AccountHeader />}>
      <RouteFailure subject='내 계정' retry={retry} />
    </BoardScreen>
  );
}
