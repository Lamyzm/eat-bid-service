/** @module 책임: 읽은 공고마다 사업장의 값 줄을 한 번만 세워 둔다. 고른 공고가 바뀌어도 줄이 같은 객체라 목록이 다시 그려지지 않는다. */
'use client';

import { useMemo } from 'react';

import type { OpenAuction } from '@/api/auctions';

import {
  useBusinessesEnd,
  useNoticeBusinesses
} from '@/app/(workspace)/work/_hooks/use-businesses';
import { usePickedBusinesses } from '@/app/(workspace)/work/_hooks/use-picked-businesses';
import type { NoticeBusiness } from '@/app/(workspace)/work/_utils/businesses';
import { ownLines, unknownOwner, type NoticeOwn } from '../_utils/notice-own';
import { useEntered } from './use-entered';
import { useNoticeValues } from './use-notice-values';

export type OwnOf = (auctionId: string) => NoticeOwn;

const WAITING: NoticeOwn = { kind: 'waiting' };

/** 머리에서 고른 사업장이고, 고르지 않았으면 등록한 사업장 모두다. 등록한 차례로 선다. */
export function useShownBusinesses(): readonly NoticeBusiness[] {
  const { businesses } = useNoticeBusinesses();
  const { picked } = usePickedBusinesses();
  return useMemo(
    () =>
      picked.length === 0
        ? businesses
        : businesses.filter(({ businessId }) => picked.includes(businessId)),
    [businesses, picked]
  );
}

export function useNoticeOwn(
  notices: readonly OpenAuction[],
  businesses: readonly NoticeBusiness[]
): OwnOf {
  const values = useNoticeValues(notices);
  const entered = useEntered();
  const registered = useBusinessesEnd();
  const owns = useMemo(
    () =>
      new Map(
        notices.map(({ auctionAttemptId }): [string, NoticeOwn] => {
          const read = values(auctionAttemptId);
          switch (read.kind) {
            case 'loading':
              return [auctionAttemptId, WAITING];
            case 'gone':
            case 'failed':
              return [auctionAttemptId, read];
            case 'row':
              return [
                auctionAttemptId,
                entered === null
                  ? WAITING
                  : {
                      kind: 'ready',
                      lines: ownLines(read.row, entered(auctionAttemptId), businesses)
                    }
              ];
          }
        })
      ),
    [notices, values, entered, businesses]
  );
  return useMemo(() => {
    const unread = unknownOwner(registered);
    return (auctionId) => unread ?? owns.get(auctionId) ?? WAITING;
  }, [owns, registered]);
}
