/**
 * @module 책임: 명단 대기 동안 판 셋(값이 놓인 자리·하한선 둘레·명단)을 실제 판과 같은 높이의 회색 막대로 세워 두고, 명단이 들어오는 순간 서버
 * 화면을 다시 받게 한다. 자리를 미리 잡아 두어 명단이 들어와도 아래 칸이 밀리지 않는다.
 */
'use client';

import type { PrivateWorkspaceScope } from '@/api/account';
import { Skeleton } from '@/shared/ui/skeleton';

import { useOutcomeArrival } from '../hooks/use-outcome';
import { FLOOR_SPREAD_PLOT_HEIGHT, VALUE_PLACE_PLOT_HEIGHT } from '../utils/panel-heights';

const PANEL = 'grid gap-3 rounded-panel bg-panel px-panel py-5 shadow-panel';
const ROSTER_ROWS = [0, 1, 2, 3, 4, 5];

export function RosterWaiting({
  scope,
  auctionId,
  expectedText
}: {
  readonly scope: PrivateWorkspaceScope | null;
  readonly auctionId: string;
  /** `11시 21분쯤 명단이 나와요` 같은 한 줄이다. */
  readonly expectedText: string;
}) {
  useOutcomeArrival(scope, auctionId);
  return (
    // 판 셋은 실제 판과 같은 자리 이름을 달아 넓은 폭에서도 같은 칸에 선다. 감싼 상태 묶음은 칸을 만들지 않는다(`contents`).
    <div className='contents' data-slot='roster-waiting'>
      {/* 줄마다 실제 판(`value-place-panel.tsx`·`floor-spread-panel.tsx`)과 같은 높이다. */}
      <section className={`post-place min-w-0 ${PANEL}`} data-slot='value-place-panel'>
        <div className='grid gap-1'>
          <div className='flex flex-wrap items-baseline gap-x-2'>
            <p className='text-table font-semibold text-ink-1'>업체들이 넣은 값</p>
            <span className='text-label text-ink-3'>단위: 기초금액 대비 %</span>
          </div>
          {/* 감싼 묶음은 칸을 만들지 않는(`contents`) 요소라 옛 엔진이 그 역할을 지우므로, 알림은 이 글 자체가 맡는다. */}
          <p
            role='status'
            data-slot='roster-waiting-status'
            className='flex min-h-10 items-center text-label font-semibold text-ink-1'
          >
            {expectedText}
          </p>
        </div>
        <div className='min-h-5' />
        <div className='min-h-5' />
        <Skeleton
          aria-hidden
          className='w-full rounded-control'
          style={{ height: VALUE_PLACE_PLOT_HEIGHT }}
        />
      </section>
      <section className={`post-spread min-w-0 ${PANEL}`} data-slot='floor-spread-panel'>
        <div className='flex flex-wrap items-baseline justify-between gap-3'>
          <p className='text-label font-bold text-ink-1'>하한선 둘레 분포</p>
          <span className='text-table text-ink-3'>&nbsp;</span>
        </div>
        <div className='min-h-5' />
        <Skeleton
          aria-hidden
          className='w-full rounded-control'
          style={{ height: FLOOR_SPREAD_PLOT_HEIGHT }}
        />
        <Skeleton aria-hidden className='h-16 w-full rounded-summary' />
      </section>
      <section className={`post-roster min-w-0 ${PANEL}`} data-slot='roster-panel'>
        <p className='text-label font-bold text-ink-1'>명단</p>
        {ROSTER_ROWS.map((row) => (
          <Skeleton key={row} aria-hidden className='h-8 w-full' />
        ))}
      </section>
    </div>
  );
}
