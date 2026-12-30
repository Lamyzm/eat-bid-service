/** @module 책임: 고른 공고 한 건의 카드 — 결과, 학교, 낙찰 업체와 개찰 시각 같은 사실, 값 사다리, 공고 상세로 가는 버튼 — 를 그린다. 고른 공고가 없거나 읽는 중이면 같은 자리에 그 까닭을 보인다. */
'use client';

import type { ResultAuctionRowWire } from '@eatbid/contracts/api/v1/me';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { monthSource } from '@/entities/value-method/utils/selected-source';
import { buildAuctionRoute } from '@/routing/auction';
import { noticeSubject } from '@/entities/notice/utils/notice-subject';
import { floorRateText } from '@/entities/notice/utils/floor-rate-text';
import { cn } from '@/shared/lib/cn';
import { formatCount, formatWon } from '@/shared/lib/number-format';
import { buttonVariants } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';
import { Skeleton } from '@/shared/ui/skeleton';

import { useBoardScope } from '../_hooks/use-board-scope';
import { useReceivedSource } from '../_hooks/use-selected-source';
import { useMethod } from '../_hooks/use-method';
import { useMineName } from '../_hooks/use-mine-name';
import { usePickedBusinesses } from '../_hooks/use-picked-businesses';
import type { CardState } from '../_utils/card-state';
import { firmNameOf } from '../_utils/firm-name';
import { dayInYear, openingDay, timeText } from '../_utils/kst-text';
import { ladderLines } from '../_utils/value-ladder';
import { FirmLink } from './firm-link';
import { NoticeLink } from './notice-link';
import { Refreshing } from './refreshing';
import { ResultTag } from './result-tag';
import { ValueLadder } from './value-ladder';

export function NoticeCard({ state }: { readonly state: CardState }) {
  switch (state.kind) {
    case 'none':
      return (
        <CardFrame head={null}>
          <p className='grid flex-1 place-items-center text-center text-label text-ink-3'>
            {state.text}
          </p>
        </CardFrame>
      );
    case 'pending':
      return (
        <CardFrame
          head={<Skeleton className='h-6 w-16' />}
          foot={<Skeleton className='h-10 w-full rounded-control' />}
        >
          <Skeleton className='h-6 w-40' />
          <Skeleton className='mt-3 h-4 w-full' />
          <Skeleton className='mt-4 min-h-40 w-full flex-1' />
        </CardFrame>
      );
    case 'failed':
      return (
        <CardFrame head={null}>
          <ReadFailure subject='공고' onRetry={state.retry} />
        </CardFrame>
      );
    case 'ready':
      return <ReadyCard row={state.row} refreshing={state.refreshing} />;
  }
}

function CardFrame({
  head,
  foot = null,
  children
}: {
  readonly head: ReactNode;
  /** 카드가 낮아 가운데가 스크롤되어도 늘 보이는 자리다. */
  readonly foot?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section data-slot='tile-sheet' aria-label='고른 공고'>
      <div data-slot='wide-head' data-corner='side' className='min-h-11'>
        {head}
      </div>
      <div className='flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4.5 pb-4'>
        {children}
      </div>
      {foot === null ? null : <div className='shrink-0 px-4.5 pb-4'>{foot}</div>}
    </section>
  );
}

function ReadyCard({
  row,
  refreshing
}: {
  readonly row: ResultAuctionRowWire;
  readonly refreshing: boolean;
}) {
  const { method } = useMethod();
  const source = useReceivedSource();
  const mineName = useMineName();
  const { picked } = usePickedBusinesses();
  return (
    <CardFrame
      head={<ResultTag result={row.result} />}
      foot={
        <Link
          href={buildAuctionRoute({ auctionId: row.auctionId, businessIds: picked })}
          className={cn(buttonVariants({ size: 'sm' }), 'w-full')}
        >
          공고 상세 보기
        </Link>
      }
    >
      <Refreshing active={refreshing}>
        <h4 className='flex text-subhead leading-snug'>
          <NoticeLink auctionId={row.auctionId} name={row.organization.label ?? '이름 없는 기관'} />
        </h4>
        <CardFacts row={row} />
        {source === null ? (
          <Skeleton className='min-h-48 w-full flex-1' />
        ) : (
          <ValueLadder
            lines={ladderLines(row, {
              picked: method,
              sole: monthSource(source, openingDay(row.openedAt).slice(0, 7)),
              mineName
            })}
          />
        )}
      </Refreshing>
    </CardFrame>
  );
}

function CardFacts({ row }: { readonly row: ResultAuctionRowWire }) {
  const { thisMonth } = useBoardScope();
  return (
    <ul className='mt-1 mb-3 flex flex-wrap gap-x-2.5 gap-y-0.5 text-label text-ink-2 tabular-nums'>
      {row.winner === null ? null : (
        <li className='flex max-w-full min-w-0 gap-1 text-caution'>
          <span className='shrink-0'>낙찰</span>
          <FirmLink
            supplierPartyId={row.winner.supplierPartyId}
            name={firmNameOf(row.winner.name)}
          />
        </li>
      )}
      <li>
        {dayInYear(openingDay(row.openedAt), thisMonth)} {timeText(row.openedAt)}
      </li>
      <li>{noticeSubject(row).text}</li>
      {row.bidderCount === null ? null : <li>{formatCount(row.bidderCount, '곳')}</li>}
      <li>기초금액 {formatWon(wholeWon(row.baseAmount.amount))}</li>
      {row.floorRate === null ? null : <li>{floorRateText(row.floorRate.value)}</li>}
    </ul>
  );
}

/** `5449680.00` → `5449680`. 원 아래는 늘 0이다. */
function wholeWon(amount: string): string {
  return amount.split('.')[0] ?? amount;
}
