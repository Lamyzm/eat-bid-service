/** @module 책임: `이 학교 최다 낙찰` 칸의 기본 모습 — 가장 많이 낙찰받은 업체와 2위부터의 막대 — 을 그린다. */
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { SchoolBidders } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { runnerRows, type RunnerRow } from '../utils/runner-rows';
import { isEachOnce } from '../utils/tile';
import './firm-lines.css';

export function FirmsFace({
  item,
  bidders: { notices, firms },
  businesses
}: {
  readonly item: string;
  readonly bidders: SchoolBidders;
  readonly businesses: readonly OwnBusiness[];
}) {
  const winners = firms.filter(({ wins }) => wins > 0);
  const [first] = winners;
  if (first === undefined)
    return (
      <>
        <TileNumber size='name'>기록 없음</TileNumber>
        <TileCaption>이 학교에는 아직 낙찰이 난 공고가 없어요</TileCaption>
      </>
    );
  if (isEachOnce(winners))
    return (
      <>
        <TileNumber size='name'>{groupDigits(winners.length)}곳</TileNumber>
        <TileCaption>
          {item} {groupDigits(notices)}건에서 한 번씩
        </TileCaption>
        <TileFigure>
          <ol data-slot='firm-lines'>
            {runnerRows(winners, businesses, 0).map((row) => (
              <OnceRow key={row.party} row={row} />
            ))}
          </ol>
        </TileFigure>
      </>
    );
  return (
    <>
      <TileNumber size='name'>{first.name}</TileNumber>
      <TileCaption>
        {item} {groupDigits(notices)}건에서 {groupDigits(first.wins)}번
      </TileCaption>
      <TileFigure>
        <ol data-slot='firm-lines' start={2}>
          {runnerRows(winners, businesses).map(({ party, name, wins, rank, mine, kept }) => (
            <li
              key={party}
              value={rank}
              data-kept={kept || undefined}
              data-tile-tone={mine ? 'sky' : undefined}
              className='text-tile-ink'
            >
              <span
                className={cn(
                  'relative isolate flex h-full items-center justify-between gap-2 overflow-hidden rounded-nav px-2.5 text-table font-bold tabular-nums',
                  mine ? 'bg-tile-ground' : 'bg-tile-track'
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'absolute inset-y-0 left-0 -z-1 rounded-nav',
                    mine ? 'bg-tile-track' : 'bg-tile-mark'
                  )}
                  style={{ width: `${(wins / first.wins) * 100}%` }}
                />
                <span className='truncate'>
                  {name}
                  {mine ? <span className='sr-only'> 내 사업장</span> : null}
                </span>
                <span>{groupDigits(wins)}번</span>
              </span>
            </li>
          ))}
        </ol>
      </TileFigure>
    </>
  );
}

/** 모두 한 번씩이라 막대와 횟수를 두지 않고 업체 이름만 세운다. */
function OnceRow({ row: { name, rank, mine, kept } }: { readonly row: RunnerRow }) {
  return (
    <li
      value={rank}
      data-kept={kept || undefined}
      data-tile-tone={mine ? 'sky' : undefined}
      className='text-tile-ink'
    >
      <span
        className={cn(
          'flex h-full items-center rounded-nav px-2.5 text-table font-bold',
          mine ? 'bg-tile-ground' : 'bg-tile-track'
        )}
      >
        <span className='truncate'>
          {name}
          {mine ? <span className='sr-only'> 내 사업장</span> : null}
        </span>
      </span>
    </li>
  );
}
