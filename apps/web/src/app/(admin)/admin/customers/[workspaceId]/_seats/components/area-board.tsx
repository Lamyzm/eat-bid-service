/**
 * @module 책임: 고객 화면의 `맡은 지역` 판을 그린다 — 지역마다 품목, 그 지역으로 가는 줄, `맡은 지역 정하기`(#1600). 넣고 빼는 일은 자리 화면 한 곳에서만 한다.
 */
'use client';

import Link from 'next/link';

import type { OperatorAccountSeatsV1Response } from '@/api/operator';
import { buildSeatRoute } from '@/routing/admin';
import { formatCount } from '@/shared/lib/number-format';
import { buttonVariants } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { useCustomerSeats } from '../hooks/use-customer-seats';
import { assignedAreas } from '../utils/present-areas';

const HEADING_ID = 'assigned-areas-title';

export function AreaBoard({
  workspaceId,
  inUse,
  initial
}: {
  readonly workspaceId: string;
  /** 이용 중인 고객이다. 이용 중인데 맡은 지역이 없을 때만 정하기를 이 화면의 주 단추로 올린다. */
  readonly inUse: boolean;
  readonly initial: OperatorAccountSeatsV1Response | null;
}) {
  const read = useCustomerSeats(workspaceId, initial);
  if (read === null) return null;
  const areas = assignedAreas(read.seats);
  return (
    <section
      aria-labelledby={HEADING_ID}
      className='grid content-start gap-2 rounded-panel bg-panel px-5 pt-3.5 pb-3'
    >
      <div className='flex min-h-11 items-center justify-between gap-3'>
        <h2 id={HEADING_ID} className='text-section font-bold tabular-nums'>
          맡은 지역{areas.length === 0 ? null : ` ${formatCount(areas.length, '곳')}`}
        </h2>
        {/* 사업장 칸의 `지역 정하기`는 넣을 지역을 고른다. 하는 일이 달라 이름을 다 적는다. */}
        <Link
          href={buildSeatRoute({ workspaceId })}
          className={buttonVariants({
            variant: inUse && areas.length === 0 ? 'default' : 'outline',
            size: 'sm'
          })}
        >
          맡은 지역 정하기
        </Link>
      </div>
      {areas.length === 0 ? (
        <p className='pb-2 text-body text-ink-2'>아직 맡은 지역이 없어요</p>
      ) : (
        <ul className='grid grid-cols-[repeat(auto-fill,minmax(min(100%,--spacing(80)),1fr))] gap-x-7'>
          {areas.map((area) => (
            <li key={area.areaCodeValueId} className='border-t border-line'>
              <Link
                href={buildSeatRoute({ workspaceId, areaCodeValueId: area.areaCodeValueId })}
                className='-mx-2 grid min-h-11 grid-cols-[--spacing(34)_minmax(0,1fr)_auto] items-center gap-x-3 rounded-row px-2 py-2 text-body hover:bg-surface'
              >
                <b className='font-bold break-keep'>{area.name}</b>
                <span className='break-keep text-ink-2'>{area.items}</span>
                <Icons.chevronRight aria-hidden className='size-4 text-ink-3' />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
