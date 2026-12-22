/**
 * @module 책임: 다시 계산한 성적의 기간 고르기(#1041) — 지난 1년·2년·3년 단추와 같은 줄의 직접 고르기 단추 — 와 그 아래 성적 자리를 함께
 * 그린다. 직접 고르기를 열면 앞 기간의 선택을 풀고, 조회하기 전까지는 앞 기간의 성적을 숨긴다 — 고른 범위와 다른 기간의 숫자가 그 아래에
 * 남아 있으면 고른 범위의 숫자로 읽힌다. 고른 값은 주소에 실리고 서버 화면이 다시 그린다.
 *
 * 직접 고르기 폼은 조회할 때 가는 주소를 화면이 정하므로 화면이 그린 폼을 `customRange`로 받아 연다.
 */
'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

import { cn } from '@/shared/lib/cn';

import type { CheckRangeView } from '../utils/check-range';

const CHIP = 'pressable inline-flex h-9 items-center rounded-chip px-3.5 text-label font-bold';
const SELECTED = 'bg-card text-ink-1 shadow-panel';
const IDLE = 'text-ink-2 hover:text-ink-1';
const FORM_ID = 'check-custom-range';

export function CheckRangeArea({
  range,
  customRange,
  children
}: {
  readonly range: CheckRangeView;
  /** 직접 고르기를 열면 보이는 폼이다. 조회하기가 가는 주소를 화면이 정한다. */
  readonly customRange: ReactNode;
  /** 고른 기간의 성적(또는 아직 계산하지 않았다는 칸)이다. */
  readonly children: ReactNode;
}) {
  // 주소가 직접 고른 범위면 열린 채로 시작한다. 기간 단추로 주소가 바뀌면 칸째 다시 그려져(key) 이 값도 새로 정해진다.
  const [open, setOpen] = useState(range.custom);
  // 직접 고르기를 연 동안에는 앞 기간이 고른 범위가 아니다. 주소가 이미 직접 고른 범위면 아래 성적이 그 범위의 숫자다.
  const pending = open && !range.custom;
  return (
    <>
      <div className='grid gap-3'>
        <nav
          aria-label='다시 계산한 성적 기간'
          className='flex w-fit flex-wrap gap-1 rounded-control bg-press p-1'
        >
          {range.options.map((option) => {
            const selected = option.selected && !open;
            return (
              <Link
                key={option.label}
                href={option.href}
                scroll={false}
                aria-current={selected ? 'page' : undefined}
                className={cn(CHIP, selected ? SELECTED : IDLE)}
              >
                {option.label}
              </Link>
            );
          })}
          <button
            type='button'
            aria-expanded={open}
            aria-controls={FORM_ID}
            onClick={() => setOpen((value) => !value)}
            className={cn(CHIP, open ? SELECTED : IDLE)}
          >
            직접 고르기
          </button>
        </nav>
        {open ? <div id={FORM_ID}>{customRange}</div> : null}
      </div>
      {pending ? null : children}
    </>
  );
}
