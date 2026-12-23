/** @module 책임: 달마다 건수를 막대와 숫자로 그린다. 막대 높이는 자리 높이의 비율이라 칸 크기를 따른다. */
import { MISSED_BY_MONTH, MOST_IN_MONTH } from '../utils/missed-notices';

export function MonthBars() {
  return (
    <ol
      aria-label='달마다 건수'
      className='flex h-[min(100%,10rem)] gap-[1%] text-center text-table font-bold tabular-nums'
    >
      {MISSED_BY_MONTH.map(({ month, count }) => (
        <li key={month} className='flex min-w-0 flex-1 flex-col justify-end'>
          <span className='leading-tight'>{count === 0 ? '' : count}</span>
          <span
            aria-hidden
            className='min-h-0.5 rounded-t-badge bg-tile-mark'
            style={{ height: `calc((100% - 2.25rem) * ${count / MOST_IN_MONTH})` }}
          />
          <span className='leading-tight font-medium tracking-tight whitespace-nowrap text-tile-sub'>
            <span className='sr-only'>{month}월</span>
            <span aria-hidden>{month}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}
