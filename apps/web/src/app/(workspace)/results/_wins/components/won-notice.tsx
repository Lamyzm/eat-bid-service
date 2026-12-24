/** @module 책임: 낙찰한 공고 한 줄 — 학교와 낙찰값, 개찰일, 품목, 낙찰한 내 사업장, 하한과의 차이, 금액 — 을 그린다. */
'use client';

import type { ResultAuctionRowWire } from '@eatbid/contracts/api/v1/me';

import { formatEokWon, formatValuePercent } from '@/shared/lib/number-format';

import { NoticeLink } from '@/app/(workspace)/results/_components/notice-link';
import { useBoardBusinesses } from '@/app/(workspace)/results/_hooks/use-board-businesses';
import { useBoardScope } from '@/app/(workspace)/results/_hooks/use-board-scope';
import { gapBetween, TINY_GAP } from '@/app/(workspace)/results/_utils/gap';
import { dayInYear, openingDay } from '@/app/(workspace)/results/_utils/kst-text';
import { noticeSubject } from '@/app/(workspace)/results/_utils/notice-subject';

export function WonNotice({ row }: { readonly row: ResultAuctionRowWire }) {
  const { thisMonth } = useBoardScope();
  const { nameOf } = useBoardBusinesses();
  const winner = row.mine.find(({ result }) => result === 'won');
  const { winning, floor } = row;
  return (
    <li className='border-b border-line px-3 py-2.5 last:border-0'>
      <div className='flex items-center justify-between gap-3 text-control'>
        <NoticeLink auctionId={row.auctionId} name={row.organization.label ?? '이름 없는 기관'} />
        <b className='shrink-0 text-caution tabular-nums'>
          <span className='sr-only'>낙찰값 </span>
          {winning === null ? '–' : formatValuePercent(winning.rate.value)}
        </b>
      </div>
      <p className='mt-0.5 flex flex-wrap gap-x-3 text-label text-ink-2 tabular-nums'>
        <span>{dayInYear(openingDay(row.openedAt), thisMonth)}</span>
        <span>{noticeSubject(row).text}</span>
        {winner === undefined ? null : (
          <span className='text-brand-strong'>{nameOf(winner.businessId)}</span>
        )}
        {winning === null || floor === null ? null : (
          <span>하한 {overFloor(winning.rate.value, floor.rate.value)}</span>
        )}
        {winning === null ? null : (
          <span className='ml-auto'>{formatEokWon(winning.amount.amount)}</span>
        )}
      </p>
    </li>
  );
}

/** 낙찰한 값은 하한 위다. 아주 작은 차이에도 `+`를 붙여 하한 아래로 읽히지 않게 한다. */
function overFloor(rate: string, floor: string): string {
  const gap = gapBetween(rate, floor);
  return gap === TINY_GAP ? `+${gap}` : gap;
}
