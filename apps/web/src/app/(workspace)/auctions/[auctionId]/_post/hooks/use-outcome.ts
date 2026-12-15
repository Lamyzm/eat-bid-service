/**
 * @module 책임: 명단 대기인 동안 내 결과를 `intakePoll` 주기로 다시 읽고, 명단이 들어와 상태가 바뀌는 순간 서버 화면을 다시 받는다(`router.refresh`).
 * 판 셋은 서버가 명단에서 다시 그려야 하므로 브라우저가 결과만 바꿔 끼우지 않는다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

import { myAuctionQueries, type PrivateWorkspaceScope } from '@/api/account';

export function useOutcomeArrival(scope: PrivateWorkspaceScope | null, auctionId: string) {
  const router = useRouter();
  const query = useQuery({
    ...myAuctionQueries.outcomeWatch(scope ?? { principalId: '0', workspaceId: '0' }, auctionId),
    enabled: scope !== null
  });
  const state = query.data?.kind === 'outcome' ? query.data.response.state : null;
  useEffect(() => {
    if (state === 'opened') router.refresh();
  }, [state, router]);
}
