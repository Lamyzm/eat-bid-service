/** @module 책임: 실제로 넣은 값과 `eatbid 추천`이 낙찰, 하한 이상, 하한미달이 몇 건인지와 낙찰값과의 차이를 칸 색 위의 표로 견준다. */
import { groupDigits } from '@/shared/lib/number-format';

import { gapSigned } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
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
      {lines.map(({ key, name, mine, won, above, below, gap }) => (
        <tbody key={key} className='border-t border-tile-line'>
          <tr>
            <th
              scope='row'
              className='max-w-0 py-2 pr-1 text-left font-normal [@media(height<43.75rem)]:py-1'
            >
              <b
                data-tile-tone={mine ? 'sky' : undefined}
                className='block truncate text-control leading-snug font-bold text-tile-ink'
              >
                {name}
              </b>
            </th>
            <td className='text-section leading-none font-bold'>{groupDigits(won)}</td>
            <td>{groupDigits(above)}</td>
            <td>{groupDigits(below)}</td>
            <td className='whitespace-nowrap'>{gap === null ? '–' : gapSigned(gap)}</td>
          </tr>
        </tbody>
      ))}
    </table>
  );
}
