/** @module 책임: 펼친 공고 칸 — 왼쪽 품목 고르기, 오른쪽 최근 공고 목록 — 을 잇고 고른 품목을 든다. 고른 것은 펼쳐 있는 동안만 산다. */
'use client';

import { useState } from 'react';

import type { NoticeItemFilter } from '@/api/intake';
import { TileFull, TileSide } from '@/shared/ui/expand-board/tile-full';

import { ItemPicker } from './item-picker';
import { NoticesSheet } from './notices-sheet';

export default function NoticesFull() {
  const [item, setItem] = useState<NoticeItemFilter>(null);
  return (
    <TileFull>
      <TileSide description='품목을 누르면 그 품목 공고만 나와요'>
        <ItemPicker picked={item} onPick={setItem} />
      </TileSide>
      <NoticesSheet item={item} />
    </TileFull>
  );
}
