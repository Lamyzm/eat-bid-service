/** @module 책임: 목록 판의 머리 — 목록의 이름과 수, `조건` 판, 칸 색의 범례, 걸려 있는 거름의 줄 — 를 그린다. */
'use client';

import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';
import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

import { useNoticeFilter } from '@/app/(workspace)/work/_hooks/use-notice-filter';
import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { Refreshing } from '@/app/(workspace)/work/_components/read-face';
import {
  focusNoticesHeading,
  NOTICES_HEADING
} from '@/app/(workspace)/work/_utils/notices-heading';
import { EVERY_NOTICE, hasConditions } from '@/entities/open-notice/utils/notice-search';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { useShownBusinesses } from '../hooks/use-notice-own';
import { useSearchText } from '../hooks/use-search-text';
import { listName, optionChips, widenedByChoice, widenedForNoRecord } from '../utils/present-chips';
import { namePicks } from '../utils/present-name-picks';
import { ChipRow } from './chip-row';
import { HeldCount } from './held-count';
import { MoreConditions } from './more-conditions';
import { NoticeChips } from './notice-chips';
import { NoticeSearchBox } from './notice-search-box';

export function NoticeTools({ pickArea }: { readonly pickArea?: ReactNode }) {
  const { search, change, clear } = useNoticeSearch();
  const filter = useNoticeFilter();
  const state = useNoticeSummary();
  const firms = useShownBusinesses().length;
  const written = useSearchText(search.q, (q) => change({ q }));
  const summary = state.kind === 'ready' ? state.value : null;
  const refreshing = state.kind === 'ready' && state.refreshing;
  const isWide = summary !== null && widenedByChoice(summary);
  const toFirst = () => {
    focusNoticesHeading();
    written.reset();
    clear();
  };
  return (
    <>
      <header data-slot='notices-head'>
        <h3 id={NOTICES_HEADING} tabIndex={-1}>
          {summary === null ? (
            '마감 전'
          ) : (
            <>
              {listName(summary)}{' '}
              <HeldCount
                count={formatCount(summary.total)}
                most={formatCount(Math.max(summary.open.total, summary.total))}
                aria-busy={refreshing}
                className='transition-opacity aria-busy:opacity-60'
              />
            </>
          )}
        </h3>
        <MoreConditions
          options={summary === null ? [] : optionChips(summary)}
          onChange={change}
          searchBox={
            <NoticeSearchBox
              search={written}
              picks={
                summary === null
                  ? []
                  : namePicks(written.text, summary.basis.catalog, AUCTION_ITEM_ATOMS)
              }
              onPick={({ patch }) => {
                written.reset();
                change(patch);
              }}
            />
          }
        />
        {hasConditions(search) && !isWide ? (
          <Button
            variant='ghost'
            className='h-8 px-2 text-label text-ink-2 max-lg:h-11'
            aria-label='조건 초기화'
            onClick={toFirst}
          >
            초기화
          </Button>
        ) : null}
        {/* 공고가 없으면 색으로 말하는 칸도 없다. */}
        {firms > 1 && summary?.total !== 0 ? (
          <p data-slot='mark-legend'>
            <i data-mark='entered' />
            넣음
            <i data-mark='offer' />
            {RECOMMENDED_NAME}
          </p>
        ) : null}
      </header>
      <div data-slot='notices-conditions'>
        <ChipRow>
          {summary === null ? null : (
            <Refreshing active={refreshing}>
              {widenedForNoRecord(summary) ? pickArea : null}
              {isWide ? (
                <Button
                  variant='chip'
                  className='h-8 rounded-chip px-2.5 max-lg:h-11'
                  onClick={toFirst}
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
            onClick={() => {
              focusNoticesHeading();
              written.reset();
              change(EVERY_NOTICE);
            }}
          >
            전체 {formatCount(summary.open.total)} 보기
          </Button>
        ) : null}
      </div>
    </>
  );
}
