/** @module 책임: 표에서 고른 공고를 기억하고 오른쪽 카드가 보일 상태로 바꾼다. 고른 공고가 새 목록에 없으면 첫 공고를 고른 것으로 본다. */
'use client';

import type { ResultAuctionRowWire } from '@eatbid/contracts/api/v1/me';
import { useState } from 'react';

import { PICK_NOTE, type CardState } from '../_utils/card-state';
import type { ReadState } from '../_utils/read-state';

export interface PickedRow {
  readonly pickedId: string | null;
  readonly pick: (auctionId: string) => void;
  readonly card: CardState;
}

/** @param first 처음 고를 공고다. 없으면 목록의 첫 공고다. */
export function usePickedRow(
  state: ReadState<{ readonly rows: readonly ResultAuctionRowWire[] }>,
  first: string | null = null
): PickedRow {
  const [chosen, pick] = useState(first);
  if (state.kind === 'pending') return { pickedId: null, pick, card: { kind: 'pending' } };
  // 실패는 표가 말하고 다시 시도도 거기서 한다.
  if (state.kind === 'failed') return { pickedId: null, pick, card: PICK_NOTE };
  const { rows } = state.value;
  const row = rows.find(({ auctionId }) => auctionId === chosen) ?? rows[0];
  return row === undefined
    ? { pickedId: null, pick, card: PICK_NOTE }
    : {
        pickedId: row.auctionId,
        pick,
        card: { kind: 'ready', row, refreshing: state.refreshing }
      };
}
