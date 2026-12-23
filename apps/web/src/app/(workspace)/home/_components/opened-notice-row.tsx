/**
 * @module 책임: 개찰한 공고 한 줄 — 학교와 결과, 사업장마다 넣은 값, 낙찰 업체의 값, 값이 선 자리 — 을 그린다. 시계와 이번 달 칸이 같은 공고를 같은
 * 모습으로 보인다.
 */
'use client';

import type { ReactNode } from 'react';

import { formatBidValuePercent, formatValuePercent } from '@/shared/lib/number-format';

import { useHomeBusinesses } from '../_hooks/use-home-businesses';
import { eatbidOf, type OpenedNotice } from '../_utils/notices';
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

const EATBID = 'text-eatbid';

export function OpenedNoticeRow({
  notice,
  mark
}: {
  readonly notice: OpenedNotice;
  /** 학교 옆의 표지다(`새 결과`). */
  readonly mark?: ReactNode;
}) {
  const { businesses, nameOf } = useHomeBusinesses();
  const ownName = (businessId: string) => (businesses.length === 1 ? '내 값' : nameOf(businessId));
  const track = valueTrack(notice, ownName);
  const eatbid = eatbidOf(notice.bids);
  return (
    <li className='border-b border-line px-2.5 py-2.75 last:border-0'>
      <div className='flex items-center justify-between gap-3'>
        <span className='flex min-w-0 items-center gap-2'>
          <NoticeName auctionId={notice.auctionId} organization={notice.organization} />
          {mark}
        </span>
        <ResultTag result={notice.result} />
      </div>
      <p className='mt-0.5 flex flex-wrap gap-x-4 text-label'>
        {notice.bids.map((bid) => (
          // 한 사업장의 두 값은 붙어 서고 줄이 바뀌어도 떨어지지 않는다.
          <span key={bid.businessId} className='inline-flex flex-wrap gap-x-1.5'>
            <NamedValue
              // 여럿이 넣은 공고는 어느 사업장이 낙찰받았는지 이름 옆에 쓴다.
              name={`${ownName(bid.businessId)}${bid.won && notice.bids.length > 1 ? ' 낙찰' : ''}`}
              value={valueText(bid.rate)}
              className='text-brand-strong'
            />
            {eatbid.kind === 'each' ? (
              <NamedValue name='eatbid 값' value={eatbidText(bid.eatbidRate)} className={EATBID} />
            ) : null}
          </span>
        ))}
        {eatbid.kind === 'one' ? (
          <NamedValue name='eatbid 값' value={eatbidText(eatbid.rate)} className={EATBID} />
        ) : null}
        {notice.result === 'won' || (notice.winner ?? notice.winningRate) === null ? null : (
          <NamedValue
            name={notice.winner === null ? '실제 낙찰' : <FirmName {...notice.winner} />}
            value={valueText(notice.winningRate)}
            className='text-caution'
          />
        )}
        {/* 하한은 자의 회색 끝이 보인다. 자는 읽기 도구에 없어 글로만 남긴다. */}
        {notice.floorRate === null ? null : (
          <span className='sr-only'>하한 {formatValuePercent(notice.floorRate)}</span>
        )}
      </p>
      {track === null ? null : <ValueTrackLine marks={track} />}
    </li>
  );
}

/** 값을 모르면 `–`이고 지어내지 않는다. */
function valueText(rate: string | null): string {
  return rate === null ? '–' : formatValuePercent(rate);
}

function eatbidText(rate: string | null): string {
  return rate === null ? '–' : formatBidValuePercent(rate);
}
