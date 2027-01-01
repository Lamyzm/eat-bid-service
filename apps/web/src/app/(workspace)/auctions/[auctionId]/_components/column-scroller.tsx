/**
 * @module 책임: 그림과 표가 같은 열을 나눠 갖는 가운데 자리다. 열이 많으면 옆으로 넘어가고 처음에는 맨 오른쪽(최근)이나 고른 열이 보인다. 보이는 폭에는 늘 온전한 열만 서고, 가려진
 * 열은 넘기는 단추로 본다. 고른 열의 띠가 그림과 표를 함께 덮고, 열은 마우스로 짚거나 방향키로 고른다.
 */
'use client';

import { useId, type MouseEvent, type ReactNode } from 'react';

import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';
import { Slider } from '@/shared/ui/slider';

import { useWholeColumns } from '../_hooks/use-whole-columns';

export function ColumnScroller({
  label,
  count,
  active,
  columnRem,
  belowHead,
  stand,
  spoken,
  steps,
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
  /** 표 머리 줄 아래에 있는 줄들의 높이(css 길이)다. 넘기는 단추가 머리 줄의 왼쪽 빈 자리에 서서 그림을 가리지 않는다. */
  readonly belowHead: string;
  /** 보는 열이 바뀌면 달라지는 글이다. 바뀔 때마다 고른 열이 보이는 자리에서 다시 시작하고, 창 폭만 바뀌면 보던 자리에 남는다. */
  readonly stand: string;
  /** 고른 열을 읽어 주는 글이다. */
  readonly spoken: string | null;
  /** 열 하나에 고를 것이 여럿일 때의 방향키다. 없으면 열을 하나씩 옮긴다. */
  readonly steps?: {
    readonly count: number;
    readonly active: number;
    readonly columnOf: (step: number) => number;
    readonly onStep: (step: number) => void;
  };
  readonly onHover: (index: number | null) => void;
  readonly onPick: (index: number) => void;
  readonly children: ReactNode;
}) {
  const name = useId();
  const { scroller, wide, fit, hidden, onScroll } = useWholeColumns({
    count,
    active,
    columnRem,
    stand
  });
  const turn = (way: -1 | 1) => {
    const view = scroller.current;
    if (view === null) return;
    const column = view.scrollWidth / count;
    view.scrollBy({ left: way * Math.max(1, fit - 1) * column, behavior: 'smooth' });
  };

  const { count: most, active: at } = steps ?? { count, active };
  const clamp = (index: number, end = count) => Math.max(0, Math.min(end - 1, index));
  const indexAt = (event: MouseEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    return clamp(Math.floor(((event.clientX - box.left) / box.width) * count));
  };
  const step = (next: number) => {
    const index = clamp(next, most);
    // 마우스가 그림 위에 멈춰 있어도 짚은 열을 놓아야 방향키로 고른 열이 보이고, 다음 방향키가 거기서 이어진다.
    onHover(null);
    if (steps === undefined) onPick(index);
    else steps.onStep(index);
    const view = scroller.current;
    if (view === null) return;
    const column = view.scrollWidth / count;
    const left = (steps?.columnOf(index) ?? index) * column;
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
        value={[at + 1]}
        min={1}
        max={Math.max(2, most)}
        // 가장자리 맞춤은 열이 바뀔 때마다 손잡이의 자리를 재느라 화면 전체의 배치를 다시 셈한다. 보이지 않는 손잡이라 맞출 것이 없다.
        thumbAlignment='center'
        onValueChange={(next) => step((typeof next === 'number' ? next : (next[0] ?? 1)) - 1)}
        // 가운데 맞춤이면 끝 열의 손잡이가 밖으로 반쯤 나간다. 자르지 않으면 바깥 판에 가로 스크롤 막대가 생긴다.
        className='pointer-events-none absolute inset-x-0 top-0 w-auto overflow-hidden opacity-0 data-horizontal:w-auto'
      />
      <span aria-live='polite' className='sr-only'>
        {spoken}
      </span>
      <div
        ref={scroller}
        data-slot='column-scroller'
        className='flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto [scrollbar-width:none]'
        onScroll={onScroll}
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
            className='pointer-events-none absolute inset-y-0 left-0 rounded-row bg-plot-picked'
            style={{ width: `${100 / count}%`, transform: `translateX(${active * 100}%)` }}
          />
          {children}
        </div>
      </div>
      {wide > 1 ? (
        <div className='absolute right-full z-2 flex pr-1' style={{ bottom: belowHead }}>
          <TurnButton way={-1} ended={!hidden.before} onTurn={turn} />
          <TurnButton way={1} ended={!hidden.after} onTurn={turn} />
        </div>
      ) : null}
    </div>
  );
}

/** 더 넘길 열이 없으면 흐려진다. 사라지면 자판으로 끝까지 넘긴 사람이 초점을 잃는다. */
function TurnButton({
  way,
  ended,
  onTurn
}: {
  readonly way: -1 | 1;
  readonly ended: boolean;
  readonly onTurn: (way: -1 | 1) => void;
}) {
  const Arrow = way < 0 ? Icons.chevronLeft : Icons.chevronRight;
  return (
    <Button
      variant='neutral'
      aria-label={way < 0 ? '이전 보기' : '다음 보기'}
      aria-disabled={ended}
      onClick={() => {
        if (!ended) onTurn(way);
      }}
      className='size-8 rounded-full bg-transparent p-0 max-md:size-11'
    >
      <Arrow aria-hidden className='size-4' />
    </Button>
  );
}
