/**
 * @module 책임: 개찰 전 판 — 지난 낙찰 탭(그림·낙찰 업체), 이 학교 지난 낙찰 표, 오른쪽 값 칸 — 을 한 판 틀에 놓는다. 낙찰 업체 목록은 한 벌만
 * 그리고 판 폭에 따라 탭 자리와 셋째 칸 사이에서 자리만 바꾼다.
 */
'use client';

import type { ReactNode } from 'react';

import type { WinnerLineView } from '@/entities/organization-bidders/utils/winners-view';
import { WinnersList } from '@/entities/organization-bidders/components/winners-list';
import { formatCount } from '@/shared/lib/number-format';
import { EmptyState } from '@/shared/ui/empty-state';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/shared/ui/tabs';

import { PastAwardsTable } from '@/app/(workspace)/auctions/[auctionId]/_past/components/past-awards-table';
import { filterPast } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/filter-past';
import type { PastAwardsView } from '@/app/(workspace)/auctions/[auctionId]/_past/utils/past-view';
import type { PastView } from '@/app/(workspace)/auctions/[auctionId]/_utils/auction-search';
import { usePastConditions } from '../hooks/use-past-conditions';
import { usePastView } from '../hooks/use-past-view';
import { usePickedBusiness } from '../hooks/use-picked-business';
import { useWideBoard } from '../hooks/use-wide-board';
import type { ValueRailView } from '../utils/value-rail-view';
import { PastAwardsPanel } from './past-awards-panel';
import { ValueRail } from './value-rail';
import './pre-screen.css';

const PANEL = 'rounded-panel bg-panel shadow-panel';

function PastTable({
  past,
  rail
}: {
  readonly past: PastAwardsView;
  readonly rail: ValueRailView;
}) {
  const { conditions } = usePastConditions();
  const rows = filterPast(past, conditions);
  const ids = rail.kind === 'values' ? rail.businesses.map((business) => business.businessId) : [];
  const { picked } = usePickedBusiness(ids);
  const pickedBusiness =
    rail.kind === 'values'
      ? rail.businesses.find((business) => business.businessId === picked)
      : undefined;
  return (
    <section
      aria-labelledby='past-table-title'
      className={`pre-table grid gap-3 px-panel py-5 ${PANEL}`}
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='past-table-title' className='text-label font-bold text-ink-1'>
          이 학교 지난 낙찰
        </h2>
        <span className='text-table text-ink-3'>{formatCount(rows.length)}</span>
      </div>
      {rows.length === 0 ? (
        <EmptyState title='조건에 맞는 지난 낙찰이 없어요' />
      ) : (
        <PastAwardsTable
          rows={rows}
          caption='이 학교 지난 낙찰. 위 그림과 같은 조건이에요.'
          picked={
            pickedBusiness === undefined
              ? null
              : { businessId: pickedBusiness.businessId, name: pickedBusiness.name }
          }
          showFloor
        />
      )}
    </section>
  );
}

export function PreScreen({
  past,
  winners,
  rail,
  sameDay
}: {
  readonly past: PastAwardsView;
  readonly winners: readonly WinnerLineView[];
  readonly rail: ValueRailView;
  /** 같은 날 이 학교 공고 칸이다. 없으면 null이다. */
  readonly sameDay: ReactNode;
}) {
  const { attach, wide } = useWideBoard();
  const { view, setView } = usePastView(wide);
  return (
    <div ref={attach} className='pre-frame'>
      <Tabs
        value={view}
        onValueChange={(next) => setView(next as PastView)}
        className='pre-board'
        data-view={view}
        data-slot='pre-board'
      >
        <div className='pre-tabs rounded-t-panel border-b border-line bg-panel px-panel py-3 shadow-panel'>
          <TabsList variant='sm' aria-label='지난 낙찰 보기'>
            <TabsTrigger value='past'>지난 낙찰</TabsTrigger>
            <TabsTrigger value='winners' className='pre-winners-tab'>
              낙찰 업체
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent
          value='past'
          keepMounted
          className='pre-past rounded-b-panel bg-panel shadow-panel'
        >
          <PastAwardsPanel view={past} />
        </TabsContent>
        {/* 낙찰 업체는 탭 판이 아니라 한 벌의 판이다. 좁은 판에서는 `낙찰 업체` 탭을 골랐을 때만, 넓은 판에서는 늘 셋째 칸에 CSS가 세운다 —
          탭 판으로 두면 고르지 않은 동안 Base UI가 `hidden`·`inert`를 달아 넓은 판에서 읽히지도 눌리지도 않는다. */}
        <section
          aria-labelledby='pre-winners-title'
          data-slot='pre-winners'
          className='pre-winners grid content-start gap-3 rounded-b-panel bg-panel px-panel py-5 shadow-panel'
        >
          <div className='flex items-baseline justify-between gap-3'>
            <h2
              id='pre-winners-title'
              className='pre-winners-title text-label font-bold text-ink-1'
            >
              낙찰 업체
            </h2>
            <span className='text-table text-ink-3'>
              지난 1년 {formatCount(winners.length, '곳')}
            </span>
          </div>
          <WinnersList
            lines={winners}
            caption='이 학교 지난 1년 낙찰 업체'
            empty={<EmptyState title='지난 1년 낙찰 업체가 없어요' />}
          />
        </section>
        <PastTable past={past} rail={rail} />
        <aside className='pre-rail grid min-w-0 grid-cols-1 gap-4' aria-label='eatbid 값'>
          <ValueRail view={rail} />
          {sameDay}
        </aside>
      </Tabs>
    </div>
  );
}
