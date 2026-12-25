/**
 * @module 책임: 펼친 지난 낙찰에서 그림과 표를 누른 단추보다 한 박자 늦게 그린다. 표를 배치하는 시간이 길어 함께 그리면 누른 단추까지 늦게 바뀐다. 줄의 켜짐과 고른 공고는 늦추지
 * 않는다. 다음 누름이 지금 상태에서 셈해야 빠르게 두 번 눌러도 한 번이 사라지지 않는다.
 */
'use client';

import { useDeferredValue, useMemo } from 'react';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import type { PastLine } from '../utils/past-lines';
import { placeAmong } from '../utils/past-view';

interface PastDrawing {
  readonly rounds: readonly Round[];
  readonly lines: readonly PastLine[];
  readonly compare: boolean;
  readonly offset: boolean;
  readonly joined: boolean;
  /** 표 머리에 품목을 적는가다. */
  readonly items: boolean;
  /** 명단을 다 읽지 못해 건수를 말할 수 없다. */
  readonly uncounted: boolean;
  readonly nameOf: (round: Round, party: string) => string;
}

export function useDrawnPicture(
  { rounds, lines, compare, offset, joined, items, uncounted, nameOf }: PastDrawing,
  pointed: { readonly hovered: string | null; readonly picked: string | null }
) {
  const drawn = useDeferredValue(
    useMemo(
      () => ({ rounds, lines, compare, offset, joined, items, uncounted, nameOf }),
      [rounds, lines, compare, offset, joined, items, uncounted, nameOf]
    )
  );
  const active = placeAmong(drawn.rounds, pointed.hovered, pointed.picked);
  const picture = useMemo(() => ({ ...drawn, active }), [drawn, active]);
  // 이름은 표의 줄과 나란히 서므로 줄 수는 표를 따르고 켜짐만 지금 것을 적는다.
  const names = useMemo(
    () =>
      drawn.lines === lines
        ? lines
        : drawn.lines.map((line) => {
            const on = lines.find(({ key }) => key === line.key)?.on ?? false;
            return on === line.on ? line : { ...line, on };
          }),
    [drawn, lines]
  );
  return {
    picture,
    names,
    items: drawn.items,
    uncounted: drawn.uncounted,
    nameOf: drawn.nameOf
  };
}
