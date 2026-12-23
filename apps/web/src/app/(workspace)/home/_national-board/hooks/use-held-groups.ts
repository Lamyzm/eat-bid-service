/**
 * @module 책임: 목록을 읽는 중(내렸거나 마우스를 올렸거나 안에 초점이 있음)이면 새 묶음을 붙들었다가, 다 읽거나 단추를 누르면 보인다. 붙드는 규칙은
 * `held-groups`가 갖고 여기서는 상태만 든다.
 */
'use client';

import { useState, type PointerEvent } from 'react';

import type { IntakeFeedGroup } from '@/api/intake';
import { useReading, type ReadingProbe } from '@/capabilities/live-intake';

import { newestOf, splitHeld, type HeldGroups } from '../utils/held-groups';

export interface HeldGroupsControl extends HeldGroups<IntakeFeedGroup>, ReadingProbe {
  /** 방금 맨 위에 붙은 건수다. 처음 그린 목록이면 0이다. */
  readonly added: number;
  /** 기다리던 묶음을 보인다. */
  readonly showWaiting: () => void;
  /** 목록을 감싼 자리에 단다. 손가락은 올려 두는 것이 아니라 누르는 것이라 세지 않는다. */
  readonly hover: {
    readonly onPointerEnter: (event: PointerEvent) => void;
    readonly onPointerLeave: () => void;
  };
}

export function useHeldGroups(groups: readonly IntakeFeedGroup[]): HeldGroupsControl {
  const [reading, setReading] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [seen, setSeen] = useState(() => newestOf(groups));
  const [added, setAdded] = useState(0);
  const { topRef, listRef } = useReading(setReading);
  const held = splitHeld(groups, seen);
  const show = () => {
    setSeen(newestOf(groups));
    setAdded(held.waiting);
  };
  // 읽는 중이 아니면 그리는 동안 바로 반영한다(React "You Might Not Need an Effect"의 앞 값 견주기). effect로 미루면 단추가 한 번 비쳤다 사라진다.
  if (!reading && !hovered && (held.waiting > 0 || (seen === null && groups.length > 0))) show();
  return {
    ...held,
    added,
    showWaiting: show,
    topRef,
    listRef,
    hover: {
      onPointerEnter: ({ pointerType }) => setHovered(pointerType === 'mouse'),
      onPointerLeave: () => setHovered(false)
    }
  };
}
