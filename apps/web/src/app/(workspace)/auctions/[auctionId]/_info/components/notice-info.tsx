/** @module 책임: 공고의 온 이름, 공고번호, 금액, 하한, 학교 위치, 맨 아래에 넣을 단추를 여는 펼침을 그린다. 모르는 항목은 줄을 두지 않는다. */
'use client';

import type { ReactNode } from 'react';

import { NAVER_MAP_SEARCH_BASE } from '@/shared/lib/external-urls';
import { formatValuePercent } from '@/shared/lib/number-format';
import { CopyValue } from '@/shared/ui/copy-value';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/ui/popover';

import { useAuctionScope } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-auction-scope';
import { useOutcome } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-outcome';
import { useYearBasis } from '@/app/(workspace)/auctions/[auctionId]/_hooks/use-year-basis';
import { dayClockText } from '@/app/(workspace)/auctions/[auctionId]/_utils/clock-text';
import { HEADER_TRIGGER } from '@/app/(workspace)/auctions/[auctionId]/_utils/header-trigger';
import { wonText } from '@/app/(workspace)/auctions/[auctionId]/_utils/won';

export function NoticeInfo({ children }: { readonly children: ReactNode }) {
  const { notice } = useAuctionScope();
  const outcome = useOutcome();
  const yearBasis = useYearBasis();
  const floor =
    outcome.kind === 'ready' && outcome.value.state === 'opened' ? outcome.value.floor : null;
  const { displayBidNo, openedAt, plannedAmount, floorRate, school, sido, sigungu } = notice;
  const area = [sido?.name, sigungu?.name].filter((part) => part != null).join(' ');
  return (
    <Popover>
      <PopoverTrigger appearance='bare' className={HEADER_TRIGGER}>
        공고 정보
      </PopoverTrigger>
      <PopoverContent variant='kit' align='end' className='w-90 p-4' aria-label='공고 정보'>
        <h2 className='pb-2 text-label font-bold text-ink-1'>{notice.title}</h2>
        <dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-label tabular-nums'>
          {displayBidNo === null ? null : (
            <Fact name='공고번호'>
              <CopyValue value={displayBidNo} label='공고번호' chip>
                {displayBidNo}
              </CopyValue>
            </Fact>
          )}
          {openedAt === null ? null : <Fact name='개찰'>{dayClockText(openedAt, yearBasis)}</Fact>}
          <Fact name='기초금액'>{wonText(notice.baseAmount)}</Fact>
          {plannedAmount === null ? null : <Fact name='예정가격'>{wonText(plannedAmount)}</Fact>}
          {floorRate === null ? null : <Fact name='하한율'>{Number(floorRate)}%</Fact>}
          {floor === null ? null : (
            <Fact name='하한'>
              {formatValuePercent(floor.rate.value)}, {wonText(floor.amount.amount)}
            </Fact>
          )}
          {school === null ? null : (
            <Fact name='학교 위치'>
              {area === '' ? null : <span className='mr-2'>{area}</span>}
              <a
                href={`${NAVER_MAP_SEARCH_BASE}${encodeURIComponent(`${area} ${school}`.trim())}`}
                target='_blank'
                rel='noopener noreferrer'
                className='font-semibold text-brand-strong underline-offset-4 hover:underline'
              >
                지도에서 보기
              </a>
            </Fact>
          )}
        </dl>
        {children}
      </PopoverContent>
    </Popover>
  );
}

function Fact({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  return (
    <>
      <dt className='text-ink-3'>{name}</dt>
      <dd className='min-w-0 font-medium text-ink-1'>{children}</dd>
    </>
  );
}
