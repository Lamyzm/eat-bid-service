/**
 * @module 책임: `위로`·`아래로`를 같은 자리에서 이어 누르면 처음 고른 업체가 계속 옮겨 가게 한다. 한 칸 옮기면 누르던 단추 자리에 다른 업체가 들어와, 이어
 * 누른 것이 그 업체를 옮기고 차례를 되돌린다(#1689).
 */
'use client';

import { useRef, type MouseEvent, type RefObject } from 'react';
import { flushSync } from 'react-dom';

import { samePlacePress } from '@/shared/lib/time-policy';

import type { Direction } from '../utils/reorder';

/** 손가락은 같은 자리를 눌러도 이만큼 흔들린다(px). */
const PRESS_WOBBLE = 12;

interface LastPress {
  readonly id: string;
  readonly direction: Direction;
  readonly x: number;
  readonly y: number;
  readonly at: number;
}

export interface MovedFirm {
  readonly id: string;
  /** 옮긴 뒤의 차례다. 더 옮길 곳이 없었으면 null이다. */
  readonly place: number | null;
}

export function useMoveInPlace(
  list: RefObject<HTMLElement | null>,
  move: (id: string, direction: Direction) => number | null
) {
  const last = useRef<LastPress | null>(null);
  /** 같은 자리를 이어 누른 것이면 앞의 누름을 돌려준다. 키보드는 초점이 옮긴 업체를 따라가므로 누른 단추가 늘 맞다. */
  const pressBefore = ({ clientX, clientY, timeStamp, detail }: MouseEvent): LastPress | null => {
    const before = last.current;
    return detail > 0 &&
      before !== null &&
      timeStamp - before.at < samePlacePress &&
      Math.hypot(clientX - before.x, clientY - before.y) < PRESS_WOBBLE
      ? before
      : null;
  };
  const moveInPlace = (pressedId: string, direction: Direction, press: MouseEvent): MovedFirm => {
    const { clientX: x, clientY: y, timeStamp: at } = press;
    const before = pressBefore(press);
    const id = before?.direction === direction ? before.id : pressedId;
    last.current = press.detail > 0 ? { id, direction, x, y, at } : null;
    const top = () =>
      list.current?.querySelector(`[data-firm="${id}"]`)?.getBoundingClientRect().top ?? 0;
    const from = top();
    const place = flushSync(() => move(id, direction));
    // 옮긴 업체가 화면 밖으로 나가지 않고 누르던 단추도 손 밑에 남게, 옮긴 만큼 화면을 함께 내린다.
    if (place !== null) window.scrollBy({ top: top() - from, behavior: 'instant' });
    return { id, place };
  };
  /** 맨 끝까지 옮기면 화면이 더 따라가지 못해, 이어 누르던 자리에 다른 업체의 이름이 온다. 그 업체를 고른 것으로 보지 않는다. */
  const dropMissed = (press: MouseEvent) => {
    const before = pressBefore(press);
    if (before === null || (press.target as Element).closest('[data-move]') !== null) return;
    last.current = { ...before, at: press.timeStamp };
    press.preventDefault();
    press.stopPropagation();
  };
  return { moveInPlace, dropMissed };
}
