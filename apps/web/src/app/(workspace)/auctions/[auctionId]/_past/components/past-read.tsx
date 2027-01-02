/**
 * @module 책임: 펼친 지난 낙찰의 머리글 — 고른 공고의 날짜와 낙찰 업체, 낙찰값, 하한, 차이, 참여 업체 수, `이번` 열을 고르면 넣은 값과 추천 — 을 적는다. 폭이 좁으면 뒤의
 * 숫자부터 숨는다.
 */
import type { ReactNode } from 'react';

import { pickedDayText } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import { itemText } from '@/app/(workspace)/auctions/[auctionId]/_utils/notice';
import {
  gapOf,
  gapSize,
  ratePercent,
  type Rate
} from '@/app/(workspace)/auctions/[auctionId]/_utils/rate';
import type { Round } from '@/app/(workspace)/auctions/[auctionId]/_utils/round';
import { formatCount, formatValuePercent } from '@/shared/lib/number-format';

import type { NowColumn } from '../utils/now-column';

/** 머리글이 말하는 공고다. 오래된 공고는 명단을 읽기 전까지 낙찰 업체와 참여 업체 수를 모르고, 품목과 하한율은 끝까지 모른다. */
export interface ReadRound extends Pick<Round, 'openedAt' | 'floor'> {
  readonly win: { readonly name: string | null; readonly rate: Rate } | null;
  readonly items: Round['items'] | null;
  readonly floorRate: string | null;
  readonly bidderCount: number | null;
}

export function PastRead({
  round,
  now,
  year,
  naming
}: {
  readonly round: ReadRound | undefined;
  /** `이번` 열을 골랐을 때만 있다. */
  readonly now: NowColumn | null;
  /** 여러 해의 공고가 함께 있어 날짜에 해를 붙인다. */
  readonly year: boolean;
  /** 품목이나 하한율이 다른 공고가 함께 있어 무엇의 값인지 적어야 하는가다. */
  readonly naming: { readonly item: boolean; readonly floorRate: boolean };
}) {
  return (
    <div data-slot='past-read' className='min-w-0'>
      {now !== null ? (
        <NowRead now={now} />
      ) : round === undefined ? (
        <h3 className='text-section font-bold tracking-tight text-tile-ink'>이 학교 지난 낙찰</h3>
      ) : (
        <>
          <h3 className='truncate text-section font-bold tracking-tight text-tile-ink'>
            {pickedDayText(round.openedAt, year)} {round.win?.name ?? null} 낙찰
          </h3>
          <p className='flex gap-x-3 overflow-hidden text-label whitespace-nowrap text-tile-sub tabular-nums'>
            {naming.item && round.items !== null ? (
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
            {round.bidderCount === null ? null : (
              <Fact name='참여' part='count'>
                {formatCount(round.bidderCount, '곳')}
              </Fact>
            )}
          </p>
        </>
      )}
    </div>
  );
}

/** 낙찰값과 하한이 아직 없어 고른 사업장의 값만 적는다. */
function NowRead({ now: { monthDay, mine, eatbid, note } }: { readonly now: NowColumn }) {
  return (
    <>
      <h3 className='truncate text-section font-bold tracking-tight text-tile-ink'>
        {monthDay} 이번 공고
      </h3>
      <p className='flex gap-x-3 overflow-hidden text-label whitespace-nowrap text-tile-sub tabular-nums'>
        {mine === null ? null : <Fact name='넣은 값'>{ratePercent(mine)}</Fact>}
        {eatbid === null ? null : <Fact name='추천'>{ratePercent(eatbid)}</Fact>}
        {mine === null && eatbid === null ? <span>{note}</span> : null}
      </p>
    </>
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
