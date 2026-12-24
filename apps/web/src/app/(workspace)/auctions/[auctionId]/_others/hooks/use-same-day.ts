/**
 * @module 책임: 같은 날 이 학교의 다른 공고를 읽는다. 개찰 전에는 열린 공고 목록, 그 뒤에는 학교 회차에서 온다. 판의 칸이 쓰지 않는 자료라 서버의 첫 읽기에 넣지 않고
 * 화면이 선 뒤에 부른다. 못 읽으면 단추를 두지 않는다.
 */
'use client';

import { useQuery } from '@tanstack/react-query';

import { auctionQueries } from '@/api/auctions';
import { organizationQueries } from '@/api/organizations';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { presentRounds } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { dayOf, openedSameDay, openSameDay, type SameDayNotice } from '../utils/same-day';

const NONE: readonly SameDayNotice[] = [];
/** 한 학교가 한 번에 열어 두는 공고는 이보다 훨씬 적다. */
const SCHOOL_OPEN = 100;

export function useSameDay(beforeOpening: boolean | null): readonly SameDayNotice[] {
  const { notice } = useAuctionScope();
  const { organizationId, openedAt, auctionId } = notice;
  const known = organizationId !== null && openedAt !== null && beforeOpening !== null;
  const same = { day: openedAt === null ? '1970-01-01' : dayOf(openedAt), except: auctionId };
  const open = useQuery({
    ...auctionQueries.open(
      organizationId === null
        ? null
        : { organization: organizationId, include: ['opens-at'], limit: SCHOOL_OPEN }
    ),
    enabled: known && beforeOpening,
    select: (found) => openSameDay(found, same)
  });
  const opened = useQuery({
    // KST 하루의 끝은 같은 날짜 글의 15:00Z다.
    ...organizationQueries.rounds(organizationId ?? '0', {
      period: '24m',
      before: `${same.day}T15:00:00Z`
    }),
    enabled: known && !beforeOpening,
    select: (found) =>
      found.kind === 'rounds' ? openedSameDay(presentRounds(found.response), same) : NONE
  });
  return (beforeOpening === true ? open.data : opened.data) ?? NONE;
}
