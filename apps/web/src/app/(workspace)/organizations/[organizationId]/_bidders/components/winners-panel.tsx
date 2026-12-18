/**
 * @module 책임: 이 학교 지난 1년 낙찰 업체 판 — 업체마다 한 줄(업체 실명·내 사업장 표지, 낙찰 건수), 낙찰 많은 순, 처음 여섯 줄 뒤 `N곳 모두
 * 보기` — 을 오른쪽 열의 목록 꼴로 그린다(시안 core9 school).
 *
 * 업체로 묶는 열쇠는 자주 넣는 업체 응답의 업체 id와 그 `wonCount`(eaT 낙찰 결정)다. 장부의 낙찰 업체는 이름뿐이라 그것으로 묶으면 같은
 * 이름의 다른 업체가 합쳐진다(AGENTS 2). 그래서 이 판은 지난 공고 조건(하한율)을 따르지 않고 지난 12달 모든 하한율을 센다 — 판 꼬리가 그
 * 범위를 밝힌다. 장부 줄이 업체 id를 실으면 조건으로 거른 공고에서 센다(#1119).
 */
'use client';

import { useState } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { ReadFailure } from '@/shared/ui/empty-state';

import type { BiddersView } from '@/app/(workspace)/organizations/[organizationId]/_utils/school-view';

const FIRST_LINES = 6;

export function WinnersPanel({ view }: { readonly view: BiddersView }) {
  const [open, setOpen] = useState(false);
  // 응답은 넣은 횟수 순이다. 낙찰 순으로 다시 세우되 같은 낙찰 수는 응답 순서(넣은 횟수 많은 순)를 지킨다.
  const lines =
    view.kind === 'bidders'
      ? view.lines.filter((line) => line.wonCount > 0).toSorted((a, b) => b.wonCount - a.wonCount)
      : [];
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
          <span className='text-table text-ink-3'>
            지난 1년 모든 하한율 {formatCount(lines.length, '곳')}
          </span>
        )}
      </div>
      {view.kind === 'failed' ? (
        <ReadFailure subject='낙찰 업체' />
      ) : lines.length === 0 ? (
        <p className='py-2 text-table text-ink-3'>지난 1년 낙찰 업체가 없어요</p>
      ) : (
        <>
          <ul className='grid grid-cols-1'>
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
