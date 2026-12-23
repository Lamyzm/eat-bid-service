/** @module 책임: 사업장이 많아 열로 세울 수 없을 때, 개찰을 기다리는 공고 아래에 사업장 이름과 넣은 값을 낮은 값부터 늘어놓는다. */
'use client';

import { formatValuePercent } from '@/shared/lib/number-format';

import { NoticeName } from '@/app/(workspace)/home/_components/notice-name';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import type { WaitingNotice } from '@/app/(workspace)/home/_utils/notices';
import { waitingDetail } from '../utils/hour-sheet';

export function WaitingList({ notices }: { readonly notices: readonly WaitingNotice[] }) {
  const { nameOf } = useHomeBusinesses();
  return (
    <>
      <p className='px-2.5 pt-1 text-table font-bold text-brand-strong'>내가 넣은 값</p>
      <ul>
        {notices.map((notice) => (
          <li key={notice.auctionId} className='border-b border-line px-2.5 py-2.75 last:border-0'>
            <div className='flex items-baseline gap-2'>
              <NoticeName
                auctionId={notice.auctionId}
                organization={notice.organization}
                className='shrink-0'
              />
              <span className='truncate text-label text-ink-3'>{waitingDetail(notice)}</span>
            </div>
            <ul className='mt-0.5 flex flex-wrap gap-x-3.5 text-label text-brand-strong'>
              {notice.bids.map(({ businessId, rate }) => (
                <li key={businessId}>
                  {nameOf(businessId)}{' '}
                  <b className='font-semibold tabular-nums'>
                    {rate === null ? '–' : formatValuePercent(rate)}
                  </b>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </>
  );
}
