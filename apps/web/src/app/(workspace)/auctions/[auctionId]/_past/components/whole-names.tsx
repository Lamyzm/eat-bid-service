/**
 * @module 책임: 전체 기간을 볼 때의 오른쪽 명단이다. 고른 공고 하나의 업체를 등수대로 세운다. 다른 해의 값은 읽지 않으므로 업체를 눌러 그림에 더하지 않는다.
 */
import { memo } from 'react';

import { dotDateOf } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import { FirmGo } from '@/app/(workspace)/auctions/[auctionId]/_components/firm-go';
import { rateDigits } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import { formatCount } from '@/shared/lib/number-format';
import { ReadFailure } from '@/shared/ui/empty-state';
import { TileSheet } from '@/shared/ui/expand-board/tile-full';
import { Skeleton } from '@/shared/ui/skeleton';

import type { NameRow, NamesState } from '../utils/round-names';
import { NameCells } from './name-cells';
import type { ReadRound } from './past-read';

export const WholeNames = memo(function WholeNames({
  round,
  rows,
  state,
  onRetry
}: {
  readonly round: ReadRound | undefined;
  readonly rows: readonly NameRow[];
  readonly state: NamesState;
  readonly onRetry: () => void;
}) {
  return (
    <TileSheet
      title={
        round === undefined
          ? '명단'
          : `${dotDateOf(round.openedAt)} 명단${round.bidderCount === null ? '' : ` ${formatCount(round.bidderCount, '곳')}`}`
      }
    >
      {state === 'waiting' ? (
        <Skeleton className='h-80 w-full' />
      ) : state === 'failed' ? (
        <ReadFailure subject='명단' onRetry={onRetry} />
      ) : round !== undefined && rows.length === 0 ? (
        <p className='px-2 py-6 text-center text-label text-ink-3'>고른 공고는 명단이 없어요.</p>
      ) : (
        <ul>
          {rows.map(({ key, kind, place, name, rate, party }) => (
            <li key={key} className='flex h-9 items-center gap-0.75 px-0.5 text-label max-md:h-11'>
              <NameCells kind={kind} place={place} name={name} value={rateDigits(rate)} />
              <span className='grid w-5 shrink-0 place-items-center'>
                <FirmGo party={party} name={name} />
              </span>
            </li>
          ))}
        </ul>
      )}
    </TileSheet>
  );
});
