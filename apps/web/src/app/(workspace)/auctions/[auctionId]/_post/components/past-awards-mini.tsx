/**
 * @module 책임: 개찰 뒤 아래 `이 학교 지난 낙찰` 판 — 이 공고를 짚은 작은 점 그림과 지난 낙찰 표 — 을 그린다. 조건은 지난 1년·같은 하한율로 고정이다.
 */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { EmptyState } from '@/shared/ui/empty-state';

import { PastAwardsPlot } from '@/app/(workspace)/auctions/[auctionId]/_past/components/past-awards-plot';
import { PastAwardsTable } from '@/app/(workspace)/auctions/[auctionId]/_past/components/past-awards-table';
import {
  filterPast,
  medianGap
} from '@/app/(workspace)/auctions/[auctionId]/_past/utils/filter-past';
import { pastOverflowText } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-plot';
import type { PastAwardsView } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-view';
import { PAST_MINI_PLOT_HEIGHT } from '../utils/panel-heights';

export function PastAwardsMini({ view }: { readonly view: PastAwardsView }) {
  const rows = filterPast(view, { period: '12m', off: ['base-amount'] });
  const header = view.floorRateText === null ? '지난 1년' : `지난 1년 하한율 ${view.floorRateText}`;
  return (
    <section
      aria-labelledby='past-mini-title'
      data-slot='past-awards-mini'
      className='grid gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel'
    >
      <div className='flex flex-wrap items-baseline justify-between gap-3'>
        <h2 id='past-mini-title' className='text-label font-bold text-ink-1'>
          이 학교 지난 낙찰
        </h2>
        <span className='text-table text-ink-3'>
          {header} {formatCount(rows.filter((row) => !row.isThis).length)}
        </span>
      </div>
      {rows.length === 0 ? (
        <EmptyState title='지난 1년 하한율이 같은 낙찰이 없어요' />
      ) : (
        <>
          <p className='text-table text-ink-2'>{pastOverflowText(rows.map((row) => row.gapPp))}</p>
          <PastAwardsPlot
            view={view}
            rows={rows}
            area={[]}
            medianPp={medianGap(rows)}
            height={PAST_MINI_PLOT_HEIGHT}
            label={`${view.schoolName} 지난 낙찰과 이 공고를 하한선과 견준 점 그림`}
          />
          <PastAwardsTable
            rows={rows}
            caption='이 학교 지난 낙찰. 위 그림과 같은 공고예요.'
            picked={null}
            showFloor={false}
            expandable={false}
          />
        </>
      )}
    </section>
  );
}
