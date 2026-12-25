/** @module 책임: 펼친 지난 낙찰 칸에서 고른 것을 들고, 고르는 행동마다 이름 붙은 함수로 바꾼다. 규칙은 `past-view`가 갖는다. */
'use client';

import { useCallback, useState } from 'react';

import type { AuctionItemAtom } from '@eatbid/contracts/api/v1/auctions';

import { firstView, toggleAdded, type PastView } from '../utils/past-view';

export interface PastPicks {
  readonly view: PastView;
  readonly change: (next: Partial<PastView>) => void;
  readonly showLine: (key: string, on: boolean) => void;
  readonly flipFirm: (party: string, name: string) => void;
  /** 두 번 눌러도 다시 더해지지 않는다. */
  readonly dropFirm: (party: string) => void;
}

export function usePastView(items: readonly AuctionItemAtom[]): PastPicks {
  const [view, setView] = useState(() => firstView(items));
  const change = useCallback(
    (next: Partial<PastView>) => setView((before) => ({ ...before, ...next })),
    []
  );
  const showLine = useCallback(
    (key: string, on: boolean) =>
      setView((before) => ({ ...before, shown: { ...before.shown, [key]: on } })),
    []
  );
  const flipFirm = useCallback(
    (party: string, name: string) =>
      setView((before) => ({ ...before, added: toggleAdded(before.added, party, name) })),
    []
  );
  const dropFirm = useCallback(
    (party: string) =>
      setView((before) => ({
        ...before,
        added: before.added.filter((firm) => firm.party !== party)
      })),
    []
  );
  return { view, change, showLine, flipFirm, dropFirm };
}
