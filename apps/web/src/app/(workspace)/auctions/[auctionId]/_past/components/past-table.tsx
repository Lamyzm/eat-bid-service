/**
 * @module 책임: 펼친 지난 낙찰의 그림 아래 값 표다. 열이 그림의 공고와 같은 자리에 서고, 줄이 왼쪽 이름과 오른쪽 요약에 맞물린다. 낙찰한 칸은 호박 바탕, 하한미달은
 * 옅은 글이다.
 */
import { memo } from 'react';

import { cn } from '@/shared/lib/cn';

import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import type { NowColumn } from '../utils/now-column';
import { cellOf, nowCellOf, type PastCell } from '../utils/past-cells';
import type { PastLine } from '../utils/past-lines';
import { headOf, OPEN_NOTICE } from '../utils/round-head';

const TONE: Record<PastCell['tone'], string> = {
  won: 'rounded-badge bg-plot-won font-semibold text-tile-on-won',
  low: 'text-ink-3',
  none: 'text-ink-3',
  plain: 'text-ink-1'
};

export const PastTable = memo(function PastTable({
  rounds,
  now,
  openId,
  lines,
  compare,
  items,
  offset
}: {
  readonly rounds: readonly Round[];
  readonly now: NowColumn | null;
  readonly openId: string;
  readonly lines: readonly PastLine[];
  readonly compare: boolean;
  /** 날짜 아래에 품목을 적는가다. */
  readonly items: boolean;
  readonly offset: boolean;
}) {
  return (
    <table className='w-full table-fixed border-collapse text-center text-table tabular-nums'>
      <caption className='sr-only'>공고별 낙찰값, 하한, 넣은 값</caption>
      <thead>
        <tr className='h-(--past-head) align-bottom'>
          <th scope='col' className='w-0 p-0'>
            <span className='sr-only'>값의 이름</span>
          </th>
          {rounds.map((round, index) => {
            const head = headOf(rounds, index, { compare, items, openId });
            return (
              <th key={round.auctionId} scope='col' className='p-0 pb-1 font-semibold'>
                {head?.open === true ? (
                  <span className='block text-brand-strong leading-4'>{OPEN_NOTICE}</span>
                ) : head?.year == null ? null : (
                  <span className='block text-ink-3 leading-4'>{head.year}</span>
                )}
                <span
                  className={cn(
                    'block leading-4.5',
                    compare ? 'text-label font-bold text-ink-1' : 'text-ink-2'
                  )}
                >
                  {head?.day}
                </span>
                {head?.item == null ? null : (
                  <span className='block truncate px-1 text-ink-3 leading-4'>
                    {head.item}
                    {head.firm === null ? null : `, ${head.firm}`}
                  </span>
                )}
              </th>
            );
          })}
          {now === null ? null : (
            <th scope='col' className='p-0 pb-1 font-bold text-ink-1'>
              이번
            </th>
          )}
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line.key} className='h-(--past-row)'>
            <th scope='row' className='p-0'>
              <span className='sr-only'>{line.name}</span>
            </th>
            {rounds.map((round) => {
              const cell = cellOf(line, round, { offset, places: compare });
              return (
                <td key={round.auctionId} className='p-0 whitespace-nowrap'>
                  <span className={TONE[cell.tone]}>{cell.text}</span>
                  {cell.place === null ? null : (
                    <span className='ml-1 text-ink-3'>{cell.place}</span>
                  )}
                </td>
              );
            })}
            {now === null ? null : <NowCell {...nowCellOf(line, now, offset)} />}
          </tr>
        ))}
      </tbody>
    </table>
  );
});

function NowCell({ text, tone }: PastCell) {
  return (
    <td className='p-0 whitespace-nowrap'>
      <span className={TONE[tone]}>{text}</span>
    </td>
  );
}
