/** @module 책임: `이 학교 최다 낙찰` 칸의 기본 모습 — 가장 많이 낙찰받은 업체와 2위부터의 막대 — 을 그린다. */
import { cn } from '@/shared/lib/cn';
import { groupDigits } from '@/shared/lib/number-format';
import { TileCaption, TileFigure, TileNumber } from '@/shared/ui/expand-board/tile-face';

import type { SchoolBidders } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import type { OwnBusiness } from '@/app/(workspace)/auctions/[auctionId]/_utils/names';
import { runnerRows } from '../utils/runner-rows';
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
