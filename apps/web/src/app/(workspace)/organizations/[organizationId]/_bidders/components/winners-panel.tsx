/**
 * @module 책임: 이 학교 낙찰 업체 판 — 지난 공고 조건(기간·하한율)으로 거른 공고에서 업체마다 한 줄(업체 실명·내 사업장 표지, 낙찰 건수),
 * 낙찰 많은 순, 처음 여섯 줄 뒤 `N곳 모두 보기` — 을 오른쪽 열의 목록 꼴로 그린다(시안 core9 school).
 *
 * 머리·그림·표·내 성적과 같은 거름(`filterPast`)을 지나 판 숫자가 그 공고들과 어긋나지 않는다. 업체로 묶는 열쇠는 장부의 낙찰 업체
 * id다(#1119).
 */
'use client';

import { useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

import { usePastConditions } from '@/app/(workspace)/organizations/[organizationId]/_past/hooks/use-past-conditions';
import { filterPast } from '@/app/(workspace)/organizations/[organizationId]/_past/utils/filter-past';
import type { PastView } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';
import { winnerLines } from '../utils/present-winners';

const FIRST_LINES = 6;

function emptyText(view: PastView, rowCount: number): string {
  if (view.rows.length === 0) return '지난 1년 낙찰 업체가 없어요';
  return rowCount === 0
    ? '조건에 맞는 공고가 없어요'
    : '이 조건에서는 낙찰 업체를 알 수 있는 공고가 없어요';
}

export function WinnersPanel({ view }: { readonly view: PastView }) {
  const [open, setOpen] = useState(false);
  const { conditions } = usePastConditions(view);
  const rows = filterPast(view, conditions);
  const lines = winnerLines(rows);
  return (
    <section
      aria-labelledby='school-winners-title'
      data-slot='school-winners'
      className='grid min-w-0 grid-cols-1 content-start gap-2 rounded-panel bg-panel p-panel shadow-panel'
    >
      <div className='flex items-baseline justify-between gap-3'>
        <h2 id='school-winners-title' className='text-label font-bold text-ink-1'>
          낙찰 업체
        </h2>
        {lines.length === 0 ? null : (
          <span className='text-table text-ink-3'>{formatCount(lines.length, '곳')}</span>
        )}
      </div>
      {lines.length === 0 ? (
        <p className='py-2 text-table text-ink-3'>{emptyText(view, rows.length)}</p>
      ) : (
        <>
          <ul id='school-winners-list' className='grid grid-cols-1'>
            {(open ? lines : lines.slice(0, FIRST_LINES)).map((line, index) => (
              <li
                key={line.key}
                className={`flex min-h-row items-center justify-between gap-3 px-1 text-table ${index > 0 ? 'border-t border-line' : ''}`}
              >
                <span className='flex min-w-0 items-center gap-1.5'>
                  <span className='truncate font-semibold text-ink-1'>{line.name}</span>
                  {line.mine ? <Badge variant='kit'>내 사업장</Badge> : null}
                </span>
                <span className='shrink-0 text-ink-1 tabular-nums'>
                  {formatCount(line.wonCount)}
                </span>
              </li>
            ))}
          </ul>
          {lines.length > FIRST_LINES ? (
            <Button
              variant='chip'
              className='w-full'
              aria-expanded={open}
              aria-controls='school-winners-list'
              onClick={() => setOpen((value) => !value)}
            >
              {open ? '접기' : `${formatCount(lines.length, '곳')} 모두 보기`}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}
