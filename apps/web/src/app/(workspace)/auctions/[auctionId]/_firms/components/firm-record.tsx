/** @module 책임: 고른 업체 하나의 이름, 낙찰과 참여 횟수, 공고마다 하한에서 떨어진 값의 그림을 칸 색 위에 그린다. */
'use client';

import Link from 'next/link';

import { buildFirmRoute } from '@/routing/firm';
import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { Icons } from '@/shared/ui/icons';
import { Skeleton } from '@/shared/ui/skeleton';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import type { SchoolBidder } from '@/app/(workspace)/auctions/[auctionId]/_utils/bidders';
import { DRAWN_NOTICES, type FirmGap } from '../utils/firm-gaps';
import { GapPlot } from './gap-plot';

export function FirmRecord({
  firm: { party, name, wins, bids, above },
  mine,
  gaps,
  recent
}: {
  readonly firm: SchoolBidder;
  readonly mine: boolean;
  /** 명단을 아직 받지 못했으면 null이다. */
  readonly gaps: readonly (FirmGap | null)[] | null;
  /** 그림이 공고를 다 담지 못했는지다. */
  readonly recent: boolean;
}) {
  const { firmPages } = useAuctionScope();
  const counts = [
    { name: '낙찰', value: formatCount(wins, '번') },
    { name: '넣은 공고', value: formatCount(bids) },
    ...(above === null ? [] : [{ name: '하한 이상', value: formatCount(above) }])
  ];
  return (
    <>
      <div className='flex items-center gap-2.5 pt-1'>
        <h3
          className={cn(
            'min-w-0 truncate text-stat-name leading-tight font-bold tracking-tight',
            mine && 'text-plot-mine-ink'
          )}
        >
          {name}
        </h3>
        {firmPages ? (
          <Link
            href={buildFirmRoute({ supplierPartyId: party })}
            aria-label={`${name} 업체 보기`}
            className='pressable inline-flex h-8 shrink-0 items-center gap-0.5 rounded-row bg-tile-track pr-1.5 pl-2.5 text-table font-semibold text-tile-ink outline-none hover:bg-tile-line focus-visible:outline-2 focus-visible:outline-tile-ink'
          >
            업체 보기
            <Icons.chevronRight aria-hidden className='size-3.5' />
          </Link>
        ) : null}
      </div>
      <dl className='flex gap-4.5 tabular-nums'>
        {counts.map(({ name: label, value }) => (
          <div key={label}>
            <dt className='text-table text-tile-sub'>{label}</dt>
            <dd className='text-heading font-bold'>{value}</dd>
          </div>
        ))}
      </dl>
      <div className='flex max-h-140 min-h-0 flex-1 flex-col'>
        {gaps === null ? (
          <Skeleton className='min-h-0 flex-1 bg-tile-track' />
        ) : (
          <GapPlot name={name} mine={mine} gaps={gaps} />
        )}
      </div>
      <p className='text-table text-tile-sub'>
        하한과 얼마나 차이 나게 넣었나
        {recent ? <span className='inline-block pl-1'>(최근 {DRAWN_NOTICES}건)</span> : null}
      </p>
    </>
  );
}
