/**
 * @module 책임: 개찰한 공고 한 줄 — 학교와 결과, 사업장마다 넣은 값, 낙찰 업체의 값, 값이 선 자리 — 을 그린다. 시계와 이번 달 칸이 같은 공고를 같은
 * 모습으로 보인다.
 */
'use client';

import type { ReactNode } from 'react';

import { formatBidValuePercent, formatValuePercent } from '@/shared/lib/number-format';

import { useHomeBusinesses } from '../_hooks/use-home-businesses';
import type { OpenedNotice } from '../_utils/notices';
import { valueTrack } from '../_utils/value-track';
import { FirmName } from './firm-name';
import { NoticeName } from './notice-name';
import { ResultTag } from './result-tag';
import { ValueTrackLine } from './value-track';

/** 이름과 값 한 짝이다. */
function NamedValue({
  name,
  value,
  className
}: {
  readonly name: ReactNode;
  readonly value: string;
  readonly className: string;
}) {
  return (
    <span className={className}>
      {name} <b className='font-semibold tabular-nums'>{value}</b>
    </span>
  );
}

/** 값을 모르면 `–`이고 지어내지 않는다. */
function valueText(rate: string | null): string {
  return rate === null ? '–' : formatValuePercent(rate);
}

export function OpenedNoticeRow({
  notice,
  mark
}: {
  readonly notice: OpenedNotice;
  /** 학교 옆의 표지다(`새 결과`). */
  readonly mark?: ReactNode;
}) {
  const { businesses, nameOf } = useHomeBusinesses();
  const track = valueTrack(notice);
  const winner = notice.result === 'won' ? null : notice.winner;
  return (
    <li className='border-b border-line px-2.5 py-2.75 last:border-0'>
      <div className='flex items-center justify-between gap-3'>
        <span className='flex min-w-0 items-center gap-2'>
          <NoticeName auctionId={notice.auctionId} organization={notice.organization} />
          {mark}
        </span>
        <ResultTag result={notice.result} />
      </div>
      <p className='mt-0.5 flex flex-wrap gap-x-3.5 text-label'>
        {notice.bids.map((bid) => (
          <NamedValue
            key={bid.businessId}
            name={businesses.length === 1 ? '내 값' : nameOf(bid.businessId)}
            value={valueText(bid.rate)}
            className='text-brand-strong'
          />
        ))}
        {winner === null ? null : (
          <NamedValue
            name={<FirmName {...winner} />}
            value={valueText(notice.winningRate)}
            className='text-caution'
          />
        )}
        {/* 사업장마다 eatbid 값이 다르면 이름은 한 번만 쓴다. */}
        {notice.eatbidRates.length === 0 ? null : (
          <NamedValue
            name='eatbid'
            value={notice.eatbidRates.map(formatBidValuePercent).join(', ')}
            className='text-eatbid'
          />
        )}
      </p>
      {track === null ? null : <ValueTrackLine track={track} />}
    </li>
  );
}
