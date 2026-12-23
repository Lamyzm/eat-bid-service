/**
 * @module 책임: 기본 칸의 달마다 막대와, 아직 숫자가 없을 때의 옅은 막대를 그린다. 막대 높이는 자리 높이의 비율이라 칸 크기를 따르고, 휴대폰은 열둘이 한 줄에 서지
 * 못해 건수와 달을 한 달 걸러 쓴다.
 */
import { cn } from '@/shared/lib/cn';

import type { MonthBar } from '../utils/present-methods';

const BARS = 'flex h-[min(100%,16rem)] gap-[1%]';
/** 막대보다 넓은 글은 줄을 바꾸지 않고 양옆으로 고르게 나온다. 두 자리 건수가 한 자리씩 쪼개지면 다른 수로 읽힌다. */
const TEXT = 'flex justify-center leading-tight whitespace-nowrap';
const GHOST = [0.4, 0.55, 0.45, 0.7, 0.6, 0.8, 0.5, 0.65, 0.75, 0.55, 0.85, 0.7] as const;

export function MonthBars({ bars }: { readonly bars: readonly MonthBar[] }) {
  return (
    <ol
      aria-label='달마다 건수'
      className={cn(BARS, 'text-center text-table font-bold tabular-nums')}
    >
      {bars.map(({ month, label, count, share }, index) => {
        const text = cn(TEXT, index % 2 === 0 && 'max-sm:invisible');
        return (
          <li key={month} className='flex min-w-0 flex-1 flex-col justify-end'>
            <span className='sr-only'>
              {label}월 {count}
            </span>
            <span aria-hidden className={text}>
              {count === 0 ? null : count}
            </span>
            <span
              aria-hidden
              className='min-h-0.5 rounded-t-badge bg-tile-mark'
              style={{ height: `calc((100% - 2.0625rem) * ${share})` }}
            />
            <span aria-hidden className={cn(text, 'font-medium tracking-tight text-tile-sub')}>
              {label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

export function GhostBars() {
  return (
    <div aria-hidden className={cn(BARS, 'items-end')}>
      {GHOST.map((share, index) => (
        <span
          // oxlint-disable-next-line react/no-array-index-key -- 자리만 채우는 그림이라 차례가 전부다.
          key={index}
          className='flex-1 rounded-t-badge bg-tile-line'
          style={{ height: `${share * 100}%` }}
        />
      ))}
    </div>
  );
}
