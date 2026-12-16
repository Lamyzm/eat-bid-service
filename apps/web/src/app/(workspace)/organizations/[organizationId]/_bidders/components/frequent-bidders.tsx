/**
 * @module 책임: 이 학교에 자주 넣는 업체 판 — 넣은 횟수 순 업체 이름과 `넣은 N건 · 낙찰 N건`, 처음 여섯 줄 뒤 `N곳 모두 보기` — 을 그린다. 내
 * 사업장 줄은 빼지 않고 `내 사업장` 표지를 단다.
 */
'use client';

import { useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';

import type { BiddersView } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

const FIRST_LINES = 6;

export function FrequentBidders({ view }: { readonly view: BiddersView }) {
  const [open, setOpen] = useState(false);
  return (
    <section
      aria-labelledby='school-bidders-title'
      data-slot='school-bidders'
      className='grid min-w-0 grid-cols-1 content-start gap-2 rounded-panel bg-panel p-panel shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='school-bidders-title' className='text-label font-bold text-ink-1'>
          자주 넣는 업체
        </h2>
        {view.kind === 'bidders' && view.lines.length > 0 ? (
          <span className='text-table text-ink-3'>
            참여 명단이 나온 공고 {formatCount(view.auctionCount)} 중
          </span>
        ) : null}
      </div>
      {view.kind === 'failed' ? (
        <ReadFailure subject='자주 넣는 업체' />
      ) : view.lines.length === 0 ? (
        <p className='py-2 text-table text-ink-3'>지난 1년 참여 명단이 없어요</p>
      ) : (
        <>
          <ul className='grid grid-cols-1'>
            {(open ? view.lines : view.lines.slice(0, FIRST_LINES)).map((line, index) => (
              <li
                key={line.key}
                className={`flex min-h-row items-center justify-between gap-3 px-1 text-table ${index > 0 ? 'border-t border-line' : ''}`}
              >
                <span className='flex min-w-0 items-center gap-1.5'>
                  <span className='truncate font-semibold text-ink-1'>{line.name}</span>
                  {line.mine ? <Badge variant='kit'>내 사업장</Badge> : null}
                </span>
                <span className='shrink-0 text-ink-1 tabular-nums'>
                  넣은 {formatCount(line.bidCount)} · 낙찰 {formatCount(line.wonCount)}
                </span>
              </li>
            ))}
          </ul>
          {view.lines.length > FIRST_LINES ? (
            <Button
              variant='chip'
              className='w-full'
              aria-expanded={open}
              onClick={() => setOpen((value) => !value)}
            >
              {open ? '접기' : `${formatCount(view.lines.length, '곳')} 모두 보기`}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}
