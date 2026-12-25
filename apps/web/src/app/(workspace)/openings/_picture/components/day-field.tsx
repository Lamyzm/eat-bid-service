/** @module 책임: 하루 그림의 canvas를 놓고 마우스·손가락·자판을 공고 고르기와 열기로 바꾼다. 낭독기에는 고른 공고의 학교와 낙찰값을 읽어 준다. */
'use client';

import { useId, useRef, type PointerEvent } from 'react';

import type { DayItem } from '@/app/(workspace)/openings/_utils/day-view';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Slider } from '@/shared/ui/slider';

import { useDayPicture } from '../hooks/use-day-picture';
import { useReturnFocus } from '../hooks/use-return-focus';
import type { Scene } from '../utils/picture';
import './day-field.css';

type Modified = Pick<MouseEvent | KeyboardEvent, 'ctrlKey' | 'metaKey'>;

/** 누른 자리에서 이보다 멀리 끌면 훑은 것이라 공고를 열지 않는다. */
const DRAG = 8;

export function DayField({
  scene,
  items,
  picked,
  shown,
  dim,
  onPick,
  onOpen
}: {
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
  const { canvas, noticeAt } = useDayPicture(scene, picked);
  const { field, leave } = useReturnFocus();
  const pressed = useRef<{ readonly x: number; readonly y: number } | null>(null);
  const labelId = useId();
  const item = picked === null ? undefined : items[picked];

  function follow(event: PointerEvent<HTMLCanvasElement>) {
    const index = noticeAt(event);
    event.currentTarget.style.cursor = index === null ? '' : 'pointer';
    if (index !== null) onPick(index);
  }

  /** 링크처럼 Ctrl(맥은 Cmd)을 누른 채면 새 탭에서 연다. */
  function open(index: number, event: Modified) {
    onOpen(index, event.ctrlKey || event.metaKey);
  }

  function openByKey(index: number, event: Modified) {
    leave();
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
      />
      {item === undefined || picked === null ? null : items.length === 1 ? (
        // 고를 공고가 하나뿐이면 옮길 데가 없다. 여는 단추만 둔다.
        <Button
          variant='ghost'
          className='pointer-events-none absolute inset-x-0 bottom-0 opacity-0'
          onClick={(event) => openByKey(picked, event)}
        >
          {spokenOf(item)}
        </Button>
      ) : (
        <>
          <span id={labelId} className='sr-only'>
            하루 개찰 그림. 왼쪽과 오른쪽 화살표로 공고를 고르고 엔터로 열어요
          </span>
          <Slider
            aria-labelledby={labelId}
            min={1}
            max={items.length}
            largeStep={10}
            value={[picked + 1]}
            getAriaValueText={(_, value) => {
              const at = items[value - 1];
              return at === undefined ? '' : spokenOf(at);
            }}
            onValueChange={(value) => {
              const [next] = [value].flat();
              if (next !== undefined) onPick(next - 1);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') openByKey(picked, event);
            }}
          />
        </>
      )}
    </div>
  );
}

const spokenOf = ({ notice }: DayItem) => `${notice.school}, 낙찰 ${notice.award.rate.text}`;
