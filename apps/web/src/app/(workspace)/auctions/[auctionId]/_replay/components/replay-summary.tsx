/** @module 책임: 실제로 넣은 값과 방식마다 낙찰, 하한 이상, 하한미달이 몇 건인지와 낙찰값과의 차이를 칸 색 위의 표로 견준다. */
import { MergedName } from '@/entities/value-method/components/merged-name';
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
            <th key={head} scope='col' className='pb-2 pl-1.5 font-medium whitespace-nowrap'>
              {head}
            </th>
          ))}
        </tr>
      </thead>
      {lines.map(({ key, name, method, note, mine, won, above, below, gap }) => (
        <tbody key={key} className='border-t border-tile-line'>
          <tr>
            <th
              scope='row'
              className='max-w-0 pt-2 pr-1 text-left font-normal [@media(height<43.75rem)]:pt-1'
            >
              <b
                data-tile-tone={mine ? 'sky' : undefined}
                className='block truncate text-control leading-snug font-bold text-tile-ink'
              >
                <MergedName name={name} sole={method} />
              </b>
            </th>
            <td className='text-section leading-none font-bold'>{groupDigits(won)}</td>
            <td>{groupDigits(above)}</td>
            <td>{groupDigits(below)}</td>
            <td className='whitespace-nowrap'>
              {gap === null ? '–' : formatPercentPointDelta(gap.text)}
            </td>
          </tr>
          <tr>
            <td
              colSpan={HEADS.length + 1}
              className='pb-2 text-left text-table leading-snug text-tile-sub [@media(height<43.75rem)]:pb-1'
            >
              {note}
            </td>
          </tr>
        </tbody>
      ))}
    </table>
  );
}
