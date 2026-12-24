/**
 * @module 책임: 다이얼의 바늘을 끌거나 방향키로 돌려 시간대를 고르게 한다. 공고가 있는 시간대에만 서고, 방향키로 옮기면 초점도 그 구슬로 간다. 고른 값은
 * 부르는 쪽이 갖는다.
 */
'use client';

import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';

import { DIAL_VIEW, dialRange, nearestHour } from '../utils/dial-geometry';
import type { DialHour } from '../utils/opening-clock';

interface DialHourInput {
  readonly hours: readonly DialHour[];
  readonly hour: number;
  readonly onPick: (hour: number) => void;
}

interface DialHourControl {
  /** 그림이 선 상자다. 누른 자리를 그림 좌표로 바꾸는 기준이다. */
  readonly dial: RefObject<HTMLDivElement | null>;
  readonly handlers: {
    readonly onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
    readonly onPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
    readonly onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  };
}

export function useDialHour({ hours, hour, onPick }: DialHourInput): DialHourControl {
  const dial = useRef<HTMLDivElement>(null);
  const listed = hours.map((entry) => entry.hour);

  const hourAt = (event: PointerEvent<HTMLDivElement>): number | null => {
    const box = dial.current?.getBoundingClientRect();
    if (box === undefined) return null;
    const point = {
      x: DIAL_VIEW.left + ((event.clientX - box.left) / box.width) * DIAL_VIEW.width,
      y: DIAL_VIEW.top + ((event.clientY - box.top) / box.height) * DIAL_VIEW.height
    };
    return nearestHour(point, listed, dialRange(hours));
  };

  return {
    dial,
    handlers: {
      onPointerDown: (event) => {
        // 손이 그림 밖으로 나가도 놓을 때까지 바늘이 따라온다.
        event.currentTarget.setPointerCapture(event.pointerId);
        const pressed = hourAt(event);
        // 바늘이 이미 가리키는 시간대도 고른 것이다. 목록을 다른 곳으로 옮겨 둔 사람은 그 시간대로 돌아가려고 누른다.
        if (pressed !== null) onPick(pressed);
      },
      onPointerMove: (event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const dragged = hourAt(event);
        if (dragged !== null && dragged !== hour) onPick(dragged);
      },
      onKeyDown: (event) => {
        const place = listed.indexOf(hour);
        const target = {
          ArrowRight: listed[place + 1],
          ArrowUp: listed[place + 1],
          ArrowLeft: listed[place - 1],
          ArrowDown: listed[place - 1],
          Home: listed[0],
          End: listed.at(-1)
        };
        if (!(event.key in target)) return;
        event.preventDefault();
        const next = target[event.key as keyof typeof target];
        if (next === undefined) return;
        onPick(next);
        dial.current?.querySelector<HTMLElement>(`[data-hour="${next}"]`)?.focus();
      }
    }
  };
}
