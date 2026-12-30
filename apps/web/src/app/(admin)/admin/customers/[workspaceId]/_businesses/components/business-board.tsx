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

import {
  BusinessDetail,
  DetailRow
} from '@/app/(admin)/admin/customers/[workspaceId]/_components/business-detail';
import { useAreaAnchor } from '../hooks/use-area-anchor';
import { businessTilesOf, emptyCountOf, openBusinessOf } from '../utils/present-tiles';
import { BusinessTiles } from './business-tiles';

const HEADING_ID = 'business-title';

interface BusinessBoardProps {
  readonly workspaceId: string;
  readonly businesses: readonly OperatorCustomerBusiness[];
  readonly slots: number | null;
  /** 서버가 읽은 시각이다. 날짜 글의 오늘을 여기서 정한다. */
  readonly asOf: string;
  readonly children: ReactNode;
}

export function BusinessBoard({
  workspaceId,
  businesses,
  slots,
  asOf,
  children
}: BusinessBoardProps) {
  const today = kstDateOf(Temporal.Instant.from(asOf));
  const read = useBusinessAreas(workspaceId);
  const forArea = useAreaAnchor();
  const [picked, setPicked] = useState<string | null>(null);
  const areas = read.kind === 'ready' ? read.areas : null;
  const open = openBusinessOf(businesses, picked, forArea, areas);
  return (
    <div className='grid gap-x-7 gap-y-6 lg:grid-cols-[minmax(0,1fr)_22rem] lg:grid-rows-[auto_1fr] 2xl:grid-cols-[minmax(0,1fr)_26rem]'>
      <section aria-labelledby={HEADING_ID} className='grid min-w-0 content-start gap-3'>
        <h2 id={HEADING_ID} tabIndex={-1} className='text-section font-bold outline-none'>
          사업장
        </h2>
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
          className='grid content-start gap-4 self-start rounded-summary bg-panel p-5 lg:col-start-2 lg:row-span-2 lg:row-start-1'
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
            headingId={HEADING_ID}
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
