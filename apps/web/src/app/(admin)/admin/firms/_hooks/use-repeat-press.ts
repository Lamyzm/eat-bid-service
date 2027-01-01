/**
 * @module 책임: 누른 자리에 다른 단추가 들어온 뒤, 같은 자리에서 이어 누른 것을 잠깐 버린다. 두 번 누르기가 그 단추까지 누르지 않게 한다(#1693).
 */
'use client';

import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react';

import { useClickGuard, type ClickGuard } from '@/shared/lib/use-click-guard';

import { isSamePlace, type PressPlace } from '../_utils/same-place';

export interface RepeatPress {
  /** 누르던 자리에 다른 것이 들어왔다. */
  readonly start: () => void;
  /** 단추들을 감싼 자리의 `onClickCapture`에 둔다. `anywhere`면 다른 자리를 누른 것도 버린다. */
  readonly drop: (event: MouseEvent, anywhere?: boolean) => void;
}

function createRepeatPress(guard: ClickGuard): RepeatPress {
  let last: PressPlace | null = null;
  return {
    start: guard.start,
    drop: (event, anywhere = false) => {
      // 키보드(detail 0)는 자리가 아니라 초점이 있는 단추를 누른다.
      if (event.detail === 0) return;
      const { clientX, clientY } = event;
      const again = last !== null && isSamePlace(last, event);
      last = { clientX, clientY };
      if ((!again && !anywhere) || !guard.covers(event)) return;
      guard.swallow(event);
      // 서너 번 이어 눌러도 손이 멈출 때까지 한 번으로 본다.
      if (again) guard.start();
    }
  };
}

export function useRepeatPress(): RepeatPress {
  const guard = useClickGuard();
  const [press] = useState(() => createRepeatPress(guard));
  return press;
}

/** `shown`은 단추들이 선 자리에 무엇이 보이는지다. 바뀐 뒤 이어 누른 것을 버릴 `onClickCapture`를 돌려준다. */
export function useDropRepeatAfter(shown: string): RepeatPress['drop'] {
  const press = useRepeatPress();
  const before = useRef(shown);
  useLayoutEffect(() => {
    if (before.current === shown) return;
    before.current = shown;
    press.start();
  }, [shown, press]);
  return press.drop;
}
