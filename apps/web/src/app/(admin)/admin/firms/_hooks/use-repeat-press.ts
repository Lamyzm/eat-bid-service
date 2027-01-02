/**
 * @module 책임: 누른 자리에 다른 단추가 들어온 뒤, 같은 자리에서 이어 누른 것을 잠깐 버린다. 두 번 누르기가 그 단추까지 누르지 않게 한다(#1693).
 */
'use client';

import { useLayoutEffect, useRef, useState, type MouseEvent } from 'react';

import { useClickGuard, type ClickGuard } from '@/shared/lib/use-click-guard';

import { isSamePress, pressOf, type Press } from '../_utils/same-place';

export interface RepeatPress {
  /** 누르던 자리에 다른 단추가 들어왔다. 서너 번 이어 눌러도 손이 멈출 때까지 한 번으로 본다. */
  readonly start: () => void;
  /** 누르던 단추가 그대로 남아 있다. 바로 온 둘째 누름만 버리고, 천천히 이어 누르는 것은 듣는다. */
  readonly startOnce: () => void;
  /** 단추들을 감싼 자리의 `onClickCapture`에 둔다. `anywhere`면 다른 자리를 누른 것도 버린다. */
  readonly drop: (event: MouseEvent, anywhere?: boolean) => void;
}

function createRepeatPress(guard: ClickGuard): RepeatPress {
  let last: Press | null = null;
  // 단추를 바꾼 누름이다. 이것을 이어 누른 것만 버린다. 바뀐 뒤 새로 누른 것끼리 견주면, 바뀐 칸에서 Enter로 두 번 저장한 것까지 버린다.
  let changedBy: Press | null = null;
  let untilStill = true;
  const begin = (wait: boolean) => () => {
    untilStill = wait;
    changedBy = last;
    guard.start();
  };
  return {
    start: begin(true),
    startOnce: begin(false),
    drop: (event, anywhere = false) => {
      const press = pressOf(event);
      const again = changedBy !== null && isSamePress(changedBy, press);
      last = press;
      if (again) changedBy = press;
      // 키보드는 초점이 있는 단추를 누른다. 다른 단추로 옮겨 누른 것은 밀린 자리에 잘못 떨어진 것이 아니다.
      const missed = anywhere && press.place !== null;
      if ((!again && !missed) || !guard.covers(event)) return;
      guard.swallow(event);
      if (again && untilStill) guard.start();
    }
  };
}

export function useRepeatPress(): RepeatPress {
  const guard = useClickGuard();
  const [press] = useState(() => createRepeatPress(guard));
  return press;
}

/**
 * 바뀐 뒤 이어 누른 것을 버릴 `onClickCapture`를 돌려준다. `buttons`는 누르는 자리에 어떤 단추들이 섰는지이고, `step`은 단추는 그대로인 채 바뀐
 * 차례다.
 */
export function useDropRepeatAfter(buttons: string, step: number): RepeatPress['drop'] {
  const press = useRepeatPress();
  const before = useRef({ buttons, step });
  useLayoutEffect(() => {
    const was = before.current;
    before.current = { buttons, step };
    if (was.buttons !== buttons) press.start();
    else if (was.step !== step) press.startOnce();
  }, [buttons, step, press]);
  return press.drop;
}
