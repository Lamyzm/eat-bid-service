/**
 * @module 책임: 같은 날 이 학교에서 개찰한 다른 공고를 읽는다. 판의 칸이 쓰지 않는 자료라 서버의 첫 읽기에 넣지 않고 화면이 선 뒤에 부른다. 못 읽으면 단추를 두지
 * 않는다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { organizationQueries } from '@/api/organizations';
import { instantMilliseconds, kstDateTextOf } from '@/shared/lib/instant-clock';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { presentRounds, type Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';

const NONE: readonly Round[] = [];

function dateOf(instant: string): string {
  return kstDateTextOf(instantMilliseconds(instant));
}

export function useSameDay(): readonly Round[] {
  const { notice } = useAuctionScope();
  const { organizationId, openedAt } = notice;
  const day = openedAt === null ? null : dateOf(openedAt);
  const { data } = useQuery({
    // KST 하루의 끝은 같은 날짜 글의 15:00Z다.
    ...organizationQueries.rounds(organizationId ?? '0', {
      period: '24m',
      before: `${day ?? '1970-01-01'}T15:00:00Z`
    }),
    enabled: organizationId !== null && day !== null,
    select: (found) =>
      found.kind === 'rounds'
        ? presentRounds(found.response).filter(
            (round) => round.auctionId !== notice.auctionId && dateOf(round.openedAt) === day
          )
        : NONE
  });
  return data ?? NONE;
}
