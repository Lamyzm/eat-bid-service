/** @module 책임: 하루 그림의 canvas를 놓고 마우스·손가락·자판을 공고 고르기와 열기로 바꾼다. 낭독기에는 고른 공고의 학교와 낙찰값을 읽어 준다. */
'use client';

import { useImperativeHandle, useRef, type PointerEvent, type Ref } from 'react';

import type { CurtainPlace } from '@/app/(workspace)/openings/_utils/curtain';
import type { DayItem } from '@/app/(workspace)/openings/_utils/day-view';
import { cn } from '@/shared/lib/cn';

import { useDayPicture } from '../hooks/use-day-picture';
import { useReturnFocus } from '../hooks/use-return-focus';
import type { Scene } from '../utils/picture';
import { NoticeKeys } from './notice-keys';
import './day-field.css';

type Modified = Pick<MouseEvent | KeyboardEvent, 'ctrlKey' | 'metaKey'>;

/** 링크처럼 Ctrl(맥은 Cmd)을 누른 채면 새 탭에서 연다. */
const inNewTab = ({ ctrlKey, metaKey }: Modified): boolean => ctrlKey || metaKey;

/** 누른 자리에서 이보다 멀리 끌면 훑은 것이라 공고를 열지 않는다. */
const DRAG = 8;
/** 마우스의 가운데 단추다. */
const MIDDLE = 1;

export function DayField({
  ref,
  scene,
  items,
  picked,
  shown,
  dim,
  onPick,
  onOpen
}: {
  readonly ref?: Ref<CurtainPlace>;
  readonly scene: Scene;
  /** 왼쪽 줄부터의 공고다. */
  readonly items: readonly DayItem[];
  readonly picked: number | null;
  /** 표를 보는 동안에는 숨긴다. 다시 볼 때 처음부터 나타나지 않게 지우지 않는다. */
  readonly shown: boolean;
  readonly dim: boolean;
  readonly onPick: (index: number) => void;
  readonly onOpen: (index: number, newTab: boolean) => void;
}) {
  const { canvas, noticeAt, curtain } = useDayPicture(scene, picked);
  const { field, leave, focus } = useReturnFocus();
  const pressed = useRef<{ readonly x: number; readonly y: number } | null>(null);

  useImperativeHandle(
    ref,
    () => ({
      curtain: (auctionId) => {
        const index = items.findIndex(({ notice }) => notice.auctionId === auctionId);
        return index < 0 ? null : curtain(index);
      },
      // 그림은 하루의 공고를 모두 보이고 있어 옮길 것이 없다.
      reveal: () => undefined,
      focus
    }),
    [items, curtain, focus]
  );

  function follow(event: PointerEvent<HTMLCanvasElement>) {
    const index = noticeAt(event);
    event.currentTarget.style.cursor = index === null ? '' : 'pointer';
    if (index !== null) onPick(index);
  }

  function open(index: number, event: Modified) {
    onOpen(index, inNewTab(event));
  }

  function openByKey(index: number, event: Modified) {
    if (!inNewTab(event)) leave();
    open(index, event);
  }

  return (
    <div
      ref={field}
      data-slot='day-field'
      className={cn('transition-opacity', dim && 'opacity-60', !shown && 'hidden')}
    >
      <canvas
        aria-hidden
        ref={canvas}
        onPointerDown={(event) => {
          pressed.current = { x: event.clientX, y: event.clientY };
          follow(event);
        }}
        onPointerMove={follow}
        onClick={(event) => {
          const start = pressed.current;
          pressed.current = null;
          if (start === null) return;
          if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > DRAG) return;
          const index = noticeAt(event);
          if (index !== null) open(index, event);
        }}
        // 가운데 단추도 링크처럼 새 탭을 연다. 막지 않으면 Windows의 자동 스크롤이 켜진다.
        onMouseDown={(event) => {
          if (event.button === MIDDLE) event.preventDefault();
        }}
        onAuxClick={(event) => {
          const index = event.button === MIDDLE ? noticeAt(event) : null;
          if (index !== null) onOpen(index, true);
        }}
      />
      {picked === null ? null : (
        <NoticeKeys
          items={items}
          picked={picked}
          onPick={onPick}
          onOpen={(event) => openByKey(picked, event)}
        />
      )}
    </div>
  );
}
