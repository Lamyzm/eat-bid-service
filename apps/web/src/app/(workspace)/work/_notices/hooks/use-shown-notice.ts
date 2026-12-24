/**
 * @module 책임: 카드에 세울 공고를 정한다. 누른 공고가 먼저이고, 누르지 않았으면 처음 세운 공고를 같은 조건의 목록에 남아 있는 동안 그대로 둔다. 새 자료나 값이
 * 들어와도 보던 카드가 다른 공고로 바뀌지 않는다.
 */
'use client';

import { useState } from 'react';

import type { OpenAuction } from '@/api/auctions';

import type { NoticeList } from '@/app/(workspace)/work/_hooks/use-notice-list';
import { firstNotice } from '../utils/first-notice';
import type { NoticeValues } from './use-notice-values';

export function useShownNotice(
  list: NoticeList | null,
  selectedId: string | null,
  values: NoticeValues
): OpenAuction | 'waiting' | null {
  const [held, setHeld] = useState<{ readonly condition: string; readonly id: string } | null>(
    null
  );
  if (list === null) return null;
  const { notices, condition } = list;
  const find = (id: string | null | undefined) =>
    notices.find(({ auctionAttemptId }) => auctionAttemptId === id);
  const shown =
    find(selectedId) ??
    (held?.condition === condition ? find(held.id) : undefined) ??
    firstNotice(notices, (id) => {
      const read = values(id);
      switch (read.kind) {
        case 'row':
          return read.row;
        case 'loading':
          return 'waiting';
        case 'gone':
        case 'failed':
          return null;
      }
    });
  if (
    shown !== null &&
    shown !== 'waiting' &&
    (held?.condition !== condition || held.id !== shown.auctionAttemptId)
  )
    setHeld({ condition, id: shown.auctionAttemptId });
  return shown;
}
