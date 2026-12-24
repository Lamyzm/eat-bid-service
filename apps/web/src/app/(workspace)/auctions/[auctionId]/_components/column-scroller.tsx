/**
 * @module 책임: 그림과 표가 같은 열을 나눠 갖는 가운데 자리다. 열이 많으면 옆으로 넘어가고 처음에는 맨 오른쪽(최근)이 보인다. 보이는 폭에는 늘 온전한 열만 서고, 가려진
 * 열이 있는 쪽에 넘기는 단추가 선다. 고른 열의 띠가 그림과 표를 함께 덮고, 열은 마우스로 짚거나 방향키로 고른다.
 */
'use client';

import { useId, useLayoutEffect, type MouseEvent, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Slider } from '@/shared/ui/slider';

import { useWholeColumns } from '../_hooks/use-whole-columns';

export function ColumnScroller({
  label,
  count,
  active,
  columnRem,
  stand,
  spoken,
  onHover,
  onPick,
  children
}: {
  /** 방향키로 고르는 것의 이름이다(`공고 고르기`). */
  readonly label: string;
  readonly count: number;
  readonly active: number;
  /** 열 하나의 가장 좁은 폭(rem)이다. */
  readonly columnRem: number;
  /** 보는 열이 바뀌면 달라지는 글이다. 바뀔 때마다 최근 끝에서 다시 시작한다. */
  readonly stand: string;
  /** 고른 열을 읽어 주는 글이다. */
  readonly spoken: string | null;
  readonly onHover: (index: number | null) => void;
  readonly onPick: (index: number) => void;
  readonly children: ReactNode;
}) {
  const name = useId();
  const { scroller, fit, hidden, look } = useWholeColumns(count, columnRem);
  const wide = Math.max(1, count / fit);
  // 보는 열이나 열 폭이 바뀌면 최근 끝으로 간다.
  const end = `${stand} ${wide}`;
  useLayoutEffect(() => {
    const view = scroller.current;
    if (end !== '') view?.scrollTo({ left: view.scrollWidth });
    look();
  }, [scroller, end, look]);
  const turn = (way: -1 | 1) => {
    const view = scroller.current;
    if (view === null) return;
    const column = view.scrollWidth / count;
    view.scrollBy({ left: way * Math.max(1, fit - 1) * column, behavior: 'smooth' });
  };

  const clamp = (index: number) => Math.max(0, Math.min(count - 1, index));
  const indexAt = (event: MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return clamp(Math.floor(((event.clientX - box.left) / box.width) * count));
  };
  const step = (next: number) => {
    const index = clamp(next);
    onPick(index);
    const view = scroller.current;
    if (view === null) return;
    const column = view.scrollWidth / count;
    const left = index * column;
    if (left < view.scrollLeft) view.scrollTo({ left });
    const over = left + column - view.scrollLeft - view.getBoundingClientRect().width;
    if (over > 0) view.scrollBy({ left: over });
  };

  return (
    <div className='relative flex min-w-0 flex-col has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-brand'>
      <span id={name} className='sr-only'>
        {label}
      </span>
      {/* 방향키와 초점은 공식 Slider가 맡고, 마우스는 아래 그림과 표가 받는다. */}
      <Slider
        aria-labelledby={name}
        value={[active + 1]}
        min={1}
        max={Math.max(2, count)}
        onValueChange={(next) => step((typeof next === 'number' ? next : (next[0] ?? 1)) - 1)}
        className='pointer-events-none absolute inset-x-0 top-0 w-auto opacity-0 data-horizontal:w-auto'
      />
      <span aria-live='polite' className='sr-only'>
        {spoken}
      </span>
      <div
        ref={scroller}
        data-slot='column-scroller'
        className='flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]'
        onScroll={look}
      >
        {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- 자판으로는 위 Slider가 같은 열을 고른다. */}
        <div
          className='relative flex shrink-0 cursor-pointer flex-col'
          style={{ width: `${wide * 100}%` }}
          onPointerMove={(event) => {
            if (event.pointerType !== 'touch') onHover(indexAt(event));
          }}
          onPointerLeave={() => onHover(null)}
          onClick={(event) => onPick(indexAt(event))}
        >
          <div aria-hidden className='pointer-events-none absolute inset-0 flex'>
            {Array.from({ length: count }, (_, index) => (
              <span key={index} className='flex-1 snap-start' />
            ))}
          </div>
          <div
            aria-hidden
            className='pointer-events-none absolute inset-y-0 rounded-row bg-plot-picked'
            style={{ left: `${(active / count) * 100}%`, width: `${100 / count}%` }}
          />
          {children}
        </div>
      </div>
      {wide > 1 && hidden.before ? <TurnButton way={-1} onTurn={turn} /> : null}
      {wide > 1 && hidden.after ? <TurnButton way={1} onTurn={turn} /> : null}
    </div>
  );
}

function TurnButton({
  way,
  onTurn
}: {
  readonly way: -1 | 1;
  readonly onTurn: (way: -1 | 1) => void;
}) {
  const Arrow = way < 0 ? Icons.chevronLeft : Icons.chevronRight;
  return (
    <Button
      variant='neutral'
      aria-label={way < 0 ? '왼쪽으로 넘기기' : '오른쪽으로 넘기기'}
      onClick={() => onTurn(way)}
      className={cn(
        'absolute top-1 z-2 size-8 rounded-full p-0 max-md:size-11',
        way < 0 ? 'left-1' : 'right-1'
      )}
    >
      <Arrow aria-hidden className='size-4' />
    </Button>
  );
}
