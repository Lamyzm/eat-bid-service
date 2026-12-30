/**
 * @module 책임: 접은 칸에서 누른 공고·업체를 들고 그 칸을 연다. 달은 주소가 갖는다. 칸이 닫히면 잊는다 — 다음에 빈 자리를 눌러 열면 앞에 고른 것이 남지 않고, 펼친 내용이 제 첫 고름을
 * 정한다.
 */
'use client';

import { useCallback, useState } from 'react';

import { useBoard } from './expand-board';

export interface TilePicked {
  /** 접은 칸에서 누른 것의 id다. 빈 자리를 눌러 열었으면 null이다. */
  readonly picked: string | null;
  readonly pick: (id: string) => void;
}

export function useTilePick(tileId: string): TilePicked {
  const { openId, open } = useBoard();
  const isOpen = openId === tileId;
  const [held, setHeld] = useState<{ readonly picked: string | null; readonly wasOpen: boolean }>({
    picked: null,
    wasOpen: isOpen
  });
  if (held.wasOpen !== isOpen) setHeld({ picked: isOpen ? held.picked : null, wasOpen: isOpen });
  const pick = useCallback(
    (id: string) => {
      setHeld((now) => ({ ...now, picked: id }));
      open(tileId);
    },
    [open, tileId]
  );
  return { picked: held.picked, pick };
}
