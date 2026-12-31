/**
 * @module 책임: 다이얼의 바늘을 끌거나 방향키로 돌려 시간대를 고르게 한다. 공고가 있는 시간대에만 서고, 방향키로 옮기면 초점도 그 구슬로 간다. 다이얼을 밀어
 * 칸을 스크롤하는 창에서는 손가락이 옆으로 끌거나 뗐을 때 고른다. 고른 값은 부르는 쪽이 갖는다.
 */
'use client';

import { useRef, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';

import { dialRange, nearestHour } from '../utils/dial-geometry';
import type { HourSlot } from '../utils/day-board';

interface DialHourInput {
  readonly hours: readonly Pick<HourSlot, 'hour'>[];
  readonly hour: number;
  readonly onPick: (hour: number) => void;
}

interface DialHourControl {
  /** 고리에 꼭 맞는 상자다. 누른 자리를 이 상자의 가운데에서 잰다. */
  readonly dial: RefObject<HTMLDivElement | null>;
  readonly handlers: {
    readonly onPointerDown: (event: PointerEvent<HTMLDivElement>) => void;
    readonly onPointerMove: (event: PointerEvent<HTMLDivElement>) => void;
    readonly onPointerUp: (event: PointerEvent<HTMLDivElement>) => void;
    readonly onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void;
  };
}

export function useDialHour({ hours, hour, onPick }: DialHourInput): DialHourControl {
  const dial = useRef<HTMLDivElement>(null);
  /** 스크롤하려고 댔을 수 있는 손가락이 닿은 자리다. 고르기 시작했거나 그런 손가락이 아니면 null이다. */
  const touched = useRef<{ readonly x: number; readonly y: number } | null>(null);
  const listed = hours.map((entry) => entry.hour);

  const hourAt = (event: PointerEvent<HTMLDivElement>): number | null => {
    const box = dial.current?.getBoundingClientRect();
    if (box === undefined) return null;
    const fromCenter = {
      x: event.clientX - (box.left + box.width / 2),
      y: event.clientY - (box.top + box.height / 2)
    };
    return nearestHour(fromCenter, listed, dialRange(hours));
  };

  // 바늘이 이미 가리키는 시간대도 고른 것이다. 목록을 다른 곳으로 옮겨 둔 사람은 그 시간대로 돌아가려고 누른다.
  const press = (event: PointerEvent<HTMLDivElement>) => {
    const pressed = hourAt(event);
    if (pressed !== null) onPick(pressed);
  };

  return {
    dial,
    handlers: {
      onPointerDown: (event) => {
        // 손이 그림 밖으로 나가도 놓을 때까지 바늘이 따라온다.
        event.currentTarget.setPointerCapture(event.pointerId);
        // 위아래로 밀면 칸이 스크롤되는 창인지는 `dial-face.css`의 `touch-action`이 정한다.
        const mayScroll =
          event.pointerType === 'touch' &&
          getComputedStyle(event.currentTarget).touchAction !== 'none';
        touched.current = mayScroll ? { x: event.clientX, y: event.clientY } : null;
        if (touched.current === null) press(event);
      },
      onPointerMove: (event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        if (touched.current !== null) {
          const across = Math.abs(event.clientX - touched.current.x);
          if (across <= Math.abs(event.clientY - touched.current.y)) return;
          touched.current = null;
        }
        const dragged = hourAt(event);
        if (dragged !== null && dragged !== hour) onPick(dragged);
      },
      onPointerUp: (event) => {
        // 브라우저가 스크롤로 가져간 손가락은 여기까지 오지 않는다.
        if (touched.current !== null) press(event);
        touched.current = null;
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
