/**
 * @module 책임: 이 학교 지난 1년 낙찰 업체 판 — 낙찰 공고마다 한 줄(업체 실명·내 사업장 표지, 개찰일·낙찰 값), 처음 여섯 줄 뒤 `N건 모두
 * 보기` — 을 오른쪽 열의 목록 꼴로 그린다. 줄 모양(`WinnerLineView`)은 공고 상세와 같은 `organization-bidders` entity가 소유한다.
 *
 * entity의 표(`WinnersList`)를 쓰지 않는 까닭: 오른쪽 열(320~360)에서 칸 셋짜리 표는 칸 사이가 판 폭의 1/4을 넘게 벌어진다(폭 훑기 시험).
 * 부품판 오른쪽 열 목록(이름 왼쪽·숫자 오른쪽 한 줄)이 시안의 꼴이다.
 */
'use client';

import { useState } from 'react';

import type { WinnerLineView } from '@/entities/organization-bidders/utils/winners-view';
import { formatCount } from '@/shared/lib/number-format';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';

const FIRST_LINES = 6;

export function WinnersPanel({ lines }: { readonly lines: readonly WinnerLineView[] }) {
  const [open, setOpen] = useState(false);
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
          <span className='text-table text-ink-3'>지난 1년 {formatCount(lines.length)}</span>
        )}
      </div>
      {lines.length === 0 ? (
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
                  <span className='text-ink-3'>{line.dateText}</span> {line.winningText}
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
              {open ? '접기' : `${formatCount(lines.length)} 모두 보기`}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}
