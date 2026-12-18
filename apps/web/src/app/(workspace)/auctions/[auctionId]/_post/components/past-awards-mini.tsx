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
import { kstClockOfEpoch } from '@/app/(workspace)/auctions/[auctionId]/_utils/kst-time';
import { PAST_MINI_PLOT_HEIGHT } from '../utils/panel-heights';

/**
 * 짚을 공고다. 명단·대기는 이 공고, 유찰은 자신이 지난 낙찰에 없으므로 같은 날 이 학교 공고를 짚는다(core9 시안). 같은 날 공고는 그림의
 * 조건(1년·같은 하한율)에 남은 줄 가운데 첫째다 — 걸러진 공고를 고르면 짚을 점이 없다.
 */
export type PastMark =
  | { readonly kind: 'this' }
  | { readonly kind: 'same-day'; readonly auctionIds: readonly string[] };

export function PastAwardsMini({
  view,
  mark
}: {
  readonly view: PastAwardsView;
  readonly mark: PastMark;
}) {
  const filtered = filterPast(view, { period: '12m', off: ['base-amount'] });
  const sameDay =
    mark.kind === 'same-day'
      ? (filtered.find((row) => mark.auctionIds.includes(row.auctionId)) ?? null)
      : null;
  const rows =
    sameDay === null
      ? filtered
      : filtered.map((row) => ({ ...row, isThis: row.auctionId === sameDay.auctionId }));
  // 그림 위 글은 시각까지(`같은 날 16:00 공고`), 표 표지는 짧게(`같은 날 공고`) — 시안 그대로다.
  const plotLabel = sameDay === null ? '이 공고' : `같은 날 ${kstClockOfEpoch(sameDay.at)} 공고`;
  const tableLabel = sameDay === null ? '이 공고' : '같은 날 공고';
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
          {header} {formatCount(filtered.filter((row) => !row.isThis).length)}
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
            // 가운데 값은 짚기 전 줄로 센다. 유찰에서 짚은 같은 날 공고는 실제 낙찰이라 빼면 안 된다.
            medianPp={medianGap(filtered)}
            height={PAST_MINI_PLOT_HEIGHT}
            thisLabel={plotLabel}
            label={`${view.schoolName} 지난 낙찰과 ${tableLabel === '이 공고' ? '이 공고' : '같은 날 공고'}를 하한선과 견준 점 그림`}
          />
          <PastAwardsTable
            rows={rows}
            caption='이 학교 지난 낙찰. 위 그림과 같은 공고예요.'
            picked={null}
            showFloor={false}
            expandable={false}
            thisText={tableLabel}
          />
        </>
      )}
    </section>
  );
}
