/**
 * @module 책임: 사업장이 많아 열로 세울 수 없을 때, 개찰 시각마다 기다리는 공고를 놓고 그 아래에 사업장 이름과 넣은 값을 낮은 값부터 늘어놓는다. 넓은 판에서는
 * 값이 학교 오른쪽에 선다.
 */
'use client';

import { formatValuePercent } from '@/shared/lib/number-format';

import { NoticeName } from '@/app/(workspace)/home/_components/notice-name';
import { useHomeBusinesses } from '@/app/(workspace)/home/_hooks/use-home-businesses';
import type { WaitingNotice } from '@/app/(workspace)/home/_utils/notices';
import type { TimeGroup } from '../utils/opening-list';
import { TimeSection } from './time-section';
import { WaitingDetail } from './waiting-detail';

export function WaitingList({
  groups,
  pointed
}: {
  readonly groups: readonly TimeGroup<WaitingNotice>[];
  readonly pointed: string | null;
}) {
  return (
    <>
      {groups.map((group) => (
        <TimeSection key={group.time} group={group} pointed={group.time === pointed}>
          <WaitingNotices notices={group.notices} />
        </TimeSection>
      ))}
    </>
  );
}

function WaitingNotices({ notices }: { readonly notices: readonly WaitingNotice[] }) {
  const { nameOf } = useHomeBusinesses();
  return (
    <ul className='@container'>
      {notices.map((notice) => (
        <li
          key={notice.auctionId}
          data-waiting=''
          className='border-b border-line px-2.5 py-2.75 last:border-0 short:py-2 @2xl:grid @2xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @2xl:gap-x-8'
        >
          <div className='flex min-w-0 items-baseline gap-x-2 @2xl:flex-wrap'>
            <NoticeName
              auctionId={notice.auctionId}
              organization={notice.organization}
              className='shrink-0'
            />
            <WaitingDetail notice={notice} className='truncate' />
          </div>
          {/* 공고마다 넣은 사업장이 달라도 이름과 값이 같은 열에 서서 값끼리 위아래로 견준다. */}
          <ul
            aria-label='내가 넣은 값'
            className='mt-1 grid grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-x-6 @2xl:mt-0 @4xl:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] @4xl:gap-x-10'
          >
            {notice.bids.map(({ businessId, rate }) => (
              <li key={businessId} className='flex items-baseline justify-between gap-2'>
                <span className='truncate text-label text-ink-2'>{nameOf(businessId)}</span>
                <b className='text-subhead font-bold text-brand-strong tabular-nums'>
                  {rate === null ? '–' : formatValuePercent(rate)}
                </b>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
