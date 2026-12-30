/** @module 책임: 한 달의 두 낙찰 건수 — 실제, 값 방식이었다면 — 를 나란한 두 막대로 그린다. 색과 막대 위에 적을 글은 놓인 자리가 준다. */
import type { ComponentType } from 'react';

import { cn } from '@/shared/lib/cn';
import { ColumnBar } from '@/shared/ui/grow-bar';

import type { MonthPair } from '../utils/month-pairs';

export function PairLanes({
  counted: { actual, replay },
  marks: [actualMark, replayMark],
  className,
  over: Over
}: {
  readonly counted: NonNullable<MonthPair['counted']>;
  /** 실제 낙찰과 값 방식이었다면의 막대 색이다. */
  readonly marks: readonly [string, string];
  readonly className?: string;
  /** 막대 바로 위의 글이다. 글이 설 높이는 `--pair-over`로 준다. 막대의 폭과 가장 큰 폭은 `--pair-bar`와 `--pair-bar-max`로 바꾼다. */
  readonly over?: ComponentType<{ readonly count: number }>;
}) {
  return (
    <span aria-hidden className={cn('flex min-h-0 flex-1 justify-center gap-0.75', className)}>
      {[
        { ...actual, key: 'actual', mark: actualMark },
        { ...replay, key: 'replay', mark: replayMark }
      ].map(({ key, count, share, mark }) => (
        <ColumnBar
          key={key}
          share={share}
          className='h-full [width:var(--pair-bar,42%)] max-w-(--pair-bar-max,1.625rem) min-w-0 flex-none [--over:var(--pair-over,0rem)]'
          barClassName={mark}
        >
          {Over === undefined ? null : <Over count={count} />}
        </ColumnBar>
      ))}
    </span>
  );
}
