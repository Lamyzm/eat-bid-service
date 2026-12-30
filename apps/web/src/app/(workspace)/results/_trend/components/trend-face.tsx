/** @module 책임: `월별 낙찰` 칸의 접은 모습 — 열두 달 낙찰 합과 달마다 막대, 고른 달의 표지 — 를 그린다. */
import { groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';
import { TilePick } from '@/shared/ui/expand-board/tile-pick';

import { EmptyFace } from '@/app/(workspace)/results/_components/read-face';
import { monthTitle } from '@/app/(workspace)/results/_utils/kst-text';
import type { MonthWins, TrendView } from '../utils/present-trend';
import './trend.css';

/** 막대 위 숫자와 아래 달 이름이 서는 높이다. */
const TEXTS = '2.75rem';

export function TrendFace({
  view,
  pickedMonth,
  onPick
}: {
  readonly view: TrendView;
  /** 기간이 달 하나일 때 그 달이다. */
  readonly pickedMonth: string | null;
  readonly onPick: (month: string) => void;
}) {
  if (view.kind === 'empty') return <EmptyFace>최근 1년에 넣은 공고가 없어요</EmptyFace>;
  return (
    <>
      <TileNumber unit='건'>{groupDigits(view.won)}</TileNumber>
      <TileCaption>{monthTitle(view.fromMonth)}부터 1년 동안</TileCaption>
      <TileFigure>
        <TrendBars months={view.months} pickedMonth={pickedMonth} onPick={onPick} />
      </TileFigure>
    </>
  );
}

function TrendBars({
  months,
  pickedMonth,
  onPick
}: {
  readonly months: readonly MonthWins[];
  readonly pickedMonth: string | null;
  readonly onPick: (month: string) => void;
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
          className='relative flex min-w-0 flex-1 flex-col justify-end text-center'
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
            style={{ height: `calc((100% - ${TEXTS}) * ${share})` }}
          />
          <span aria-hidden className='flex justify-center pt-1 font-medium text-tile-sub'>
            <span
              data-picked={month === pickedMonth || undefined}
              className='min-w-5 rounded-badge px-0.5 data-picked:bg-tile-ink data-picked:font-bold data-picked:text-tile-ground'
            >
              {label}
            </span>
          </span>
          {/* 숫자와 막대, 달 이름까지만 덮는다. 낮은 막대 위의 빈 자리를 누르면 고른 달은 그대로 두고 칸만 연다. */}
          <TilePick
            className='top-auto'
            style={{ height: `calc((100% - ${TEXTS}) * ${share} + ${TEXTS})` }}
            onPick={() => onPick(month)}
          />
        </li>
      ))}
    </ol>
  );
}
