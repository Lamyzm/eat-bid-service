/** @module 책임: `월별 낙찰` 칸의 접은 모습 — 열두 달 낙찰 합과 달마다 막대, 고른 달의 표지 — 를 그린다. */
import { groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import { EmptyFace } from '@/app/(workspace)/results/_components/read-face';
import { monthTitle } from '@/app/(workspace)/results/_utils/kst-text';
import type { MonthWins, TrendView } from '../utils/present-trend';
import './trend.css';

export function TrendFace({
  view,
  pickedMonth
}: {
  readonly view: TrendView;
  /** 기간이 달 하나일 때 그 달이다. */
  readonly pickedMonth: string | null;
}) {
  if (view.kind === 'empty') return <EmptyFace>최근 1년에 넣은 공고가 없어요</EmptyFace>;
  return (
    <>
      <TileNumber unit='건'>{groupDigits(view.won)}</TileNumber>
      <TileCaption>{monthTitle(view.fromMonth)}부터 1년 동안</TileCaption>
      <TileFigure>
        <TrendBars months={view.months} pickedMonth={pickedMonth} />
      </TileFigure>
    </>
  );
}

function TrendBars({
  months,
  pickedMonth
}: {
  readonly months: readonly MonthWins[];
  readonly pickedMonth: string | null;
}) {
  return (
    <ol
      aria-label='달마다 낙찰'
      data-slot='trend-bars'
      data-wide={months.some(({ count }) => count > 99) || undefined}
      className='flex h-full gap-1 leading-tight tabular-nums'
    >
      {months.map(({ month, label, count, share }) => (
        <li
          key={month}
          data-picked={month === pickedMonth || undefined}
          className='flex min-w-0 flex-1 flex-col justify-end text-center'
        >
          <span className='sr-only'>
            {monthTitle(month)} {count}건
          </span>
          <b aria-hidden className='flex justify-center pb-0.5 whitespace-nowrap'>
            {count}
          </b>
          <span
            aria-hidden
            className='min-h-0.5 rounded-t-badge bg-tile-won'
            style={{ height: `calc((100% - 2.75rem) * ${share})` }}
          />
          <span aria-hidden className='flex justify-center pt-1 font-medium text-tile-sub'>
            <span
              data-picked={month === pickedMonth || undefined}
              className='min-w-5 rounded-badge px-0.5 data-picked:bg-tile-ink data-picked:font-bold data-picked:text-tile-ground'
            >
              {label}
            </span>
          </span>
        </li>
      ))}
    </ol>
  );
}
