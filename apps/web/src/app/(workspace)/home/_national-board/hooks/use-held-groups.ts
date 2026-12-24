/**
 * @module 책임: 목록을 읽는 중(내렸거나 마우스를 올렸거나 안에 초점이 있음)이면 새 묶음을 기다리게 했다가, 다 읽거나 단추를 누르면 보인다. 기다리게 하는 규칙은
 * `held-groups`가 갖고 여기서는 상태만 든다.
 */
'use client';

import { useEffect, useState, type PointerEvent } from 'react';

import type { IntakeFeedGroup } from '@/api/intake';
import { useReading, type ReadingProbe } from '@/capabilities/live-intake';

import {
  countOf,
  listToDraw,
  seenAll,
  settleSeen,
  splitHeld,
  type HeldGroups
} from '../utils/held-groups';
import type { FeedRead } from './use-feed';

/** 목록을 감싼 자리에 단다. 손가락은 올려 두는 것이 아니라 누르는 것이라 세지 않는다. */
interface MouseOver {
  readonly onPointerEnter: (event: PointerEvent) => void;
  readonly onPointerLeave: () => void;
}

export interface HeldGroupsControl extends HeldGroups<IntakeFeedGroup>, ReadingProbe {
  /** 지금 그릴 목록이다. 읽는 동안 목록의 날이 바뀌었으면 받은 목록이 아니라 보던 목록이다. */
  readonly drawn: FeedRead;
  /** 받은 목록의 날이 바뀌었는데 읽는 중이라 보던 목록을 그리고 있다. 바뀐 목록이 비었으면 `waiting`은 0이다. */
  readonly isTurned: boolean;
  /** 방금 목록에 붙은 건수다. 처음 그린 목록이면 0이다. */
  readonly added: number;
  /** 기다리던 묶음을 보인다. */
  readonly showWaiting: () => void;
  readonly hover: MouseOver;
}

export function useHeldGroups(latest: FeedRead): HeldGroupsControl {
  const [scrolled, setScrolled] = useState(false);
  const [hovered, hover] = useMouseOver();
  const [last, setLast] = useState(latest);
  const [stored, setSeen] = useState(() => seenAll(latest.groups));
  const { topRef, listRef } = useReading(setScrolled);
  const reading = scrolled || hovered;
  // 그리는 동안 바로 반영한다(React "You Might Not Need an Effect"의 앞 값 견주기). effect로 미루면 단추가 한 번 비쳤다 사라진다.
  const drawn = listToDraw(latest, last, reading);
  if (drawn !== last) setLast(drawn);
  const seen = settleSeen(drawn.groups, stored, reading);
  if (seen !== stored) setSeen(seen);
  const held = splitHeld(drawn.groups, seen);
  const isTurned = drawn !== latest;
  const waiting = isTurned ? countOf(latest.groups) : held.waiting;
  return {
    drawn,
    isTurned,
    shown: held.shown,
    waiting,
    added: seen.added,
    showWaiting: () => {
      setLast(latest);
      setSeen(seenAll(latest.groups, waiting));
    },
    topRef,
    listRef,
    hover
  };
}

function useMouseOver(): readonly [boolean, MouseOver] {
  const [over, setOver] = useState(false);
  // 줄을 눌러 공고로 떠나면 마우스가 나갔다는 사건이 오지 않는다. 화면이 숨을 때 거두지 않으면 돌아온 뒤에도 읽는 중으로 남는다.
  useEffect(() => () => setOver(false), []);
  return [
    over,
    {
      onPointerEnter: ({ pointerType }) => setOver(pointerType === 'mouse'),
      onPointerLeave: () => setOver(false)
    }
  ];
}
