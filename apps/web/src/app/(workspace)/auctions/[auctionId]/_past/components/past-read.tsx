/** @module 책임: 펼친 지난 낙찰의 머리글 — 고른 공고의 날짜와 낙찰 업체, 낙찰값, 하한, 차이, 참여 업체 수 — 을 적는다. 폭이 좁으면 뒤의 숫자부터 숨는다. */
import type { ReactNode } from 'react';

import { itemText } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import { gapOf, gapSize } from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

export function PastRead({
  round,
  naming
}: {
  readonly round: Round | undefined;
  /** 품목이나 하한율이 다른 공고가 함께 있어 무엇의 값인지 적어야 하는가다. */
  readonly naming: { readonly item: boolean; readonly floorRate: boolean };
}) {
  return (
    <div data-slot='past-read' className='min-w-0'>
      {round === undefined ? (
        <h3 className='text-section font-bold tracking-tight text-tile-ink'>이 학교 지난 낙찰</h3>
      ) : (
        <>
          <h3 className='truncate text-section font-bold tracking-tight text-tile-ink'>
            {round.monthDay} {round.win?.name} 낙찰
          </h3>
          <p className='flex gap-x-3 overflow-hidden text-label whitespace-nowrap text-tile-sub tabular-nums'>
            {naming.item ? (
              <span className='font-bold text-tile-ink' data-part='item'>
                {itemText(round.items)}
                {naming.floorRate && round.floorRate !== null
                  ? `, 하한율 ${Number(round.floorRate)}%`
                  : null}
              </span>
            ) : null}
            {round.win === null ? null : (
              <Fact name='낙찰'>{formatValuePercent(round.win.rate.text)}</Fact>
            )}
            {round.floor === null ? null : (
              <Fact name='하한'>{formatValuePercent(round.floor.text)}</Fact>
            )}
            {round.win === null || round.floor === null ? null : (
              <Fact name='차이' part='gap'>
                {gapSize(gapOf(round.win.rate, round.floor))}
              </Fact>
            )}
            <Fact name='참여' part='count'>
              {formatCount(round.bidderCount, '곳')}
            </Fact>
          </p>
        </>
      )}
    </div>
  );
}

function Fact({
  name,
  part,
  children
}: {
  readonly name: string;
  readonly part?: 'gap' | 'count';
  readonly children: ReactNode;
}) {
  return (
    <span data-part={part}>
      {name} <b className='text-tile-ink'>{children}</b>
    </span>
  );
}
