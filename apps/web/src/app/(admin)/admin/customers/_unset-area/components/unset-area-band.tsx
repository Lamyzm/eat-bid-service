/**
 * @module 책임: 고객 목록 위에 `지역 정할 사업장 N곳` 띠를 그린다 — 모든 고객의 지금 사업장 가운데 넣을 지역을 모르는 사업장을 오래
 * 기다린 순으로 보이고, 줄마다 그 고객 화면의 `넣을 지역` 판으로 보낸다(#482, state-words §3.2 `area.unset`). 할 일이 없으면 띠가 없다.
 */
'use client';

import type { Temporal } from '@eatbid/domain';
import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';

import { operatorQueries } from '@/api/operator';
import { buildCustomerAreaRoute, buildCustomerRoute } from '@/routing/admin';
import { Button } from '@/shared/ui/button';
import { Icons } from '@/shared/ui/icons';

import { kstDateOfText } from '@/app/(admin)/admin/customers/_utils/pass-dates';
import { dateText } from '@/app/(admin)/admin/customers/_utils/present-customer';
import { unsetAction, unsetBusinessName, unsetCauseText } from '../utils/present-unset';

/** 띠가 고객 목록을 화면 밖으로 밀어내지 않게 접어 두는 줄 수다. 오래 기다린 줄이 위라 접힌 쪽이 덜 급하다. */
const FOLDED_ROWS = 5;

export function UnsetAreaBand({ today }: { readonly today: Temporal.PlainDate }) {
  const read = useQuery(operatorQueries.unsetBusinesses());
  const [expanded, setExpanded] = useState(false);
  // 띠는 할 일을 알리는 자리다. 읽지 못하면 목록을 가리지 않고 띠를 그리지 않는다 — 고객 화면의 `넣을 지역` 판이 같은 사실을 말한다.
  if (read.data === undefined || read.data.items.length === 0) return null;
  const { items, truncated } = read.data;
  const shown = expanded ? items : items.slice(0, FOLDED_ROWS);
  const hidden = items.length - shown.length;
  return (
    <section
      aria-labelledby='unset-area-title'
      data-slot='unset-areas'
      className='rounded-control border border-line bg-panel'
    >
      <h2
        id='unset-area-title'
        className='flex items-center gap-2.5 border-b border-line px-3.5 py-2.5 text-body font-bold'
      >
        <Icons.warning className='size-5 text-caution' aria-hidden />
        <span className='tabular-nums'>
          지역 정할 사업장 {items.length}
          {truncated ? '+' : ''}곳
        </span>
      </h2>
      <ul id='unset-area-rows' className='grid divide-y divide-line'>
        {shown.map((item) => {
          const name = unsetBusinessName(item);
          const settleFirm = unsetAction(item.supplier) === 'settle-firm';
          return (
            <li
              key={item.registeredBusinessId}
              className='flex min-h-12 flex-wrap items-center gap-x-3 gap-y-0.5 py-1 ps-9 pe-3.5 text-body'
            >
              <b className='min-w-0 truncate'>{name}</b>
              <span className='text-label text-ink-3 tabular-nums'>
                고객 {item.workspaceId} · {dateText(kstDateOfText(item.registeredAt), today)} 등록 ·{' '}
                {unsetCauseText(item.supplier)}
              </span>
              <Link
                href={
                  settleFirm
                    ? buildCustomerRoute(item.workspaceId)
                    : buildCustomerAreaRoute(item.workspaceId)
                }
                className='ms-auto inline-flex h-10 items-center text-label font-semibold whitespace-nowrap text-brand-strong hover:underline'
              >
                {settleFirm ? '업체 확정' : '지역 정하기'}
                <span className='sr-only'> {name}</span>
              </Link>
            </li>
          );
        })}
      </ul>
      {hidden === 0 && !expanded ? null : (
        <div className='border-t border-line px-3.5 py-1'>
          <Button
            variant='ghost'
            size='sm'
            aria-expanded={expanded}
            aria-controls='unset-area-rows'
            onClick={() => setExpanded((before) => !before)}
          >
            {expanded ? '접기' : `나머지 ${hidden}곳 보기`}
          </Button>
        </div>
      )}
    </section>
  );
}
