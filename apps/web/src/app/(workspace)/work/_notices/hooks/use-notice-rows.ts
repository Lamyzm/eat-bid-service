/** @module 책임: 공고 목록과 카드가 서는 데 필요한 것 — 거른 공고, 사업장마다의 값, 날마다의 건수, 지금 세울 공고 — 을 읽는다. 첫 화면과 펼친 칸 옆의 목록이 함께 쓴다. */
'use client';

import type { OpenAuction } from '@/api/auctions';

import { useCountOn } from '@/app/(workspace)/work/_hooks/use-count-on';
import { useNoticeList } from '@/app/(workspace)/work/_hooks/use-notice-list';
import { useNoticeOwn, useShownBusinesses } from '@/app/(workspace)/work/_hooks/use-notice-own';
import { useNoticeSelection } from './use-notice-selection';
import { useShownNotice } from './use-shown-notice';

const NONE: readonly OpenAuction[] = [];

export function useNoticeRows() {
  const { selectedId } = useNoticeSelection();
  const state = useNoticeList();
  const list = state.kind === 'ready' ? state.value : null;
  const businesses = useShownBusinesses();
  const ownOf = useNoticeOwn(list?.notices ?? NONE, businesses);
  const shown = useShownNotice(list, selectedId, ownOf);
  return {
    state,
    businesses,
    ownOf,
    countOn: useCountOn(list?.total ?? 0),
    shown,
    /** 지금 세울 공고의 카드다. 아직 정하지 못했거나 공고가 없으면 null이다. */
    card:
      list === null || shown === null || shown === 'waiting'
        ? null
        : {
            notice: shown,
            own: ownOf(shown.auctionAttemptId),
            firms: businesses.length,
            today: list.today,
            asOf: list.asOf
          }
  };
}

export type NoticeRows = ReturnType<typeof useNoticeRows>;
