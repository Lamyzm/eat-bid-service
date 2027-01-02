/**
 * @module 책임: 고객 한 명의 사업장 칸과 고른 사업장 판을 나란히 놓고, 어느 사업장을 펼쳤는지를 갖는다(admin-area §6). 그 아래 자리는 부르는
 * 화면이 채운다. 좁은 폭에서는 칸, 판, 아래 자리 차례로 쌓는다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import { useState, type ReactNode } from 'react';

import type { OperatorCustomerBusiness } from '@/api/operator';
import { businessNumberText } from '@/app/(admin)/admin/_utils/operator-text';
import { kstDateOf } from '@/app/(admin)/admin/_utils/pass-dates';
import { useBusinessAreas } from '@/app/(admin)/admin/customers/[workspaceId]/_business-area/hooks/use-business-areas';

import { useAreaTarget } from '../hooks/use-area-target';
import { useRemovedNotice } from '../hooks/use-removed-notice';
import { businessTilesOf, emptyCountOf, openBusinessOf } from '../utils/present-tiles';
import { BusinessDetail, DetailRow } from './business-detail';
import { BusinessTiles } from './business-tiles';
import { RemovedNotice } from './removed-notice';

const HEADING_ID = 'business-title';

interface BusinessBoardProps {
  readonly workspaceId: string;
  readonly businesses: readonly OperatorCustomerBusiness[];
  readonly slots: number | null;
  /** 서버가 읽은 시각이다. 날짜 글의 오늘을 여기서 정한다. */
  readonly asOf: string;
  /** 사업장을 더하는 폼이다. 칸이 늘어도 적던 자리가 밀리지 않도록 칸 위에 선다. 체험 계정에만 있다. */
  readonly adding?: ReactNode;
  readonly children: ReactNode;
}

export function BusinessBoard({
  workspaceId,
  businesses,
  slots,
  asOf,
  adding,
  children
}: BusinessBoardProps) {
  const today = kstDateOf(Temporal.Instant.from(asOf));
  const read = useBusinessAreas(workspaceId);
  const [picked, setPicked] = useState<string | null>(null);
  const areas = read.kind === 'ready' ? read.areas : null;
  const target = useAreaTarget(businesses, areas);
  const open = openBusinessOf(businesses, picked, target);
  const { removedNumber, noticeRef, announceRemoved } = useRemovedNotice();
  return (
    <div className='grid gap-x-7 gap-y-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] 2xl:grid-cols-[minmax(0,1fr)_26rem]'>
      <section aria-labelledby={HEADING_ID} className='grid min-w-0 content-start gap-3'>
        {/* 알림은 제목 옆에 서서 칸을 밀지 않는다. */}
        <div className='flex flex-wrap items-baseline gap-x-3'>
          <h2 id={HEADING_ID} className='text-section font-bold'>
            사업장
          </h2>
          <RemovedNotice ref={noticeRef} number={removedNumber} />
        </div>
        {adding}
        {businesses.length === 0 ? (
          <p className='text-body text-ink-3'>등록한 사업장이 없어요</p>
        ) : null}
        <BusinessTiles
          tiles={businessTilesOf(businesses, slots, areas)}
          emptyCount={emptyCountOf(slots, businesses.length)}
          openId={open?.registeredBusinessId ?? null}
          onOpen={setPicked}
          today={today}
        />
      </section>
      {open === undefined ? null : (
        <aside
          aria-labelledby='open-business-title'
          // 사업장이 많으면 칸을 훑어 내리며 고르므로 판이 따라 내려온다. 판보다 낮은 창에서 붙이면 맨 아래 단추에 닿지 못해 그대로 둔다.
          // 운영 머리는 높이 변수를 두지 않아 그 높이(4rem)를 대신 쓴다.
          className='grid content-start gap-4 self-start rounded-summary bg-panel p-5 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:[@media(min-height:54rem)]:sticky lg:[@media(min-height:54rem)]:top-20 lg:[@media(min-height:54rem)]:max-h-[calc(100dvh-var(--workspace-header-height,4rem)-2rem)] lg:[@media(min-height:54rem)]:overflow-y-auto'
        >
          <div className='grid'>
            <h3 id='open-business-title' className='text-section font-bold wrap-anywhere'>
              {open.label ?? '상호 모름'}
            </h3>
            <p className='text-label text-ink-3 tabular-nums'>
              {businessNumberText(open.businessNumber)}
            </p>
          </div>
          <BusinessDetail
            key={open.registeredBusinessId}
            workspaceId={workspaceId}
            business={open}
            onRemoved={announceRemoved}
            today={today}
          >
            <DetailRow label='이번 달 넣은 공고'>{open.monthBidCount}건</DetailRow>
          </BusinessDetail>
        </aside>
      )}
      <div className='min-w-0 lg:col-start-1'>{children}</div>
    </div>
  );
}
