/** @module 책임: 실제로 넣은 값과 방식마다 낙찰, 하한 이상, 하한미달이 몇 건인지와 낙찰값과의 차이를 칸 색 위의 표로 견준다. */
import { cn } from '@/shared/lib/cn';
import { formatPercentPointDelta, groupDigits } from '@/shared/lib/number-format';

import type { ReplayLine } from '../utils/replay-rows';

const HEADS = ['낙찰', '하한 이상', '하한미달', '낙찰값과 차이'] as const;

export function ReplaySummary({ lines }: { readonly lines: readonly ReplayLine[] }) {
  return (
    <table className='mt-auto w-full text-right text-label tabular-nums'>
      <caption className='sr-only'>실제로 넣은 값과 eatbid 값의 낙찰 건수</caption>
      <thead>
        <tr className='text-table text-tile-sub'>
          <th scope='col' className='w-1/2 p-0'>
            <span className='sr-only'>넣은 값</span>
          </th>
          {HEADS.map((head) => (
            <th key={head} scope='col' className='pb-2 pl-2 font-medium whitespace-nowrap'>
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lines.map(({ key, name, note, mine, won, above, below, gap }) => (
          <tr key={key} className='border-t border-tile-line'>
            <th scope='row' className='max-w-0 py-2 pr-2 text-left font-normal max-sm:py-1.5'>
              <b
                className={cn(
                  'block truncate text-control leading-snug font-bold',
                  mine && 'text-plot-mine-ink'
                )}
              >
                {name}
              </b>
              <span className='block text-table leading-snug text-tile-sub max-sm:hidden [@media(height<43.75rem)]:hidden'>
                {note}
              </span>
            </th>
            <td className='text-section font-bold'>{groupDigits(won)}</td>
            <td>{groupDigits(above)}</td>
            <td>{groupDigits(below)}</td>
            <td className='whitespace-nowrap'>
              {gap === null ? '–' : formatPercentPointDelta(gap.text)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
