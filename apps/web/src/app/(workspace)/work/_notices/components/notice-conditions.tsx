/** @module 책임: 걸려 있는 거름의 줄을 그린다. 누른 거름을 빼거나, 거름을 처음대로 돌리거나, 전체를 본다. 첫 화면의 목록과 사업장 하나의 목록이 함께 쓴다. */
'use client';

import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

import { Refreshing } from '@/app/(workspace)/work/_components/read-face';
import { useNoticeFilter } from '@/app/(workspace)/work/_hooks/use-notice-filter';
import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { focusNoticesHeading } from '@/app/(workspace)/work/_utils/notices-heading';
import { EVERY_NOTICE } from '@/entities/open-notice/utils/notice-search';
import { widenedByChoice, widenedForNoRecord } from '../utils/present-chips';
import { ChipRow } from './chip-row';
import { NoticeChips } from './notice-chips';
import './notice-conditions.css';

export function NoticeConditions({
  pickArea,
  onReset
}: {
  /** 최근 넣은 지역이 없는 계정에 보이는 `지역 고르기` 단추다. */
  readonly pickArea?: ReactNode;
  /** 거름을 한꺼번에 바꿀 때 함께 비울 것(찾기 칸에 적던 글)이 있으면 준다. */
  readonly onReset?: () => void;
}) {
  const { change, clear } = useNoticeSearch();
  const filter = useNoticeFilter();
  const state = useNoticeSummary();
  const summary = state.kind === 'ready' ? state.value : null;
  const reset = (apply: () => void) => {
    focusNoticesHeading();
    onReset?.();
    apply();
  };
  return (
    <div data-slot='notices-conditions'>
      <ChipRow>
        {summary === null ? null : (
          <Refreshing active={state.kind === 'ready' && state.refreshing}>
            {widenedForNoRecord(summary) ? pickArea : null}
            {widenedByChoice(summary) ? (
              <Button
                variant='chip'
                className='h-8 rounded-chip px-2.5 max-lg:h-11'
                onClick={() => reset(clear)}
              >
                최근 넣은 지역과 품목만 보기
              </Button>
            ) : null}
            <NoticeChips summary={summary} onChange={change} />
          </Refreshing>
        )}
        {/* 거름까지 못 읽었으면 아래 목록이 실패를 말한다. 건수만 못 읽었을 때 여기서 말한다. */}
        {filter.kind === 'ready' && state.kind === 'failed' ? (
          <>
            <p data-slot='card-note'>조건별 건수를 불러오지 못했어요</p>
            <Button variant='neutral' onClick={state.retry}>
              다시 시도
            </Button>
          </>
        ) : null}
      </ChipRow>
      {summary !== null && summary.total < summary.open.total ? (
        <Button
          variant='ghost'
          data-slot='notices-every'
          className='h-8 px-1 text-table font-bold text-ink-2 max-lg:h-11'
          onClick={() => reset(() => change(EVERY_NOTICE))}
        >
          전체 {formatCount(summary.open.total)} 보기
        </Button>
      ) : null}
    </div>
  );
}
