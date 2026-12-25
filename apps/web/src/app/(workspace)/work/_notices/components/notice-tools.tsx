/** @module 책임: 표 판의 머리 — 이 조건의 공고 수, 전체 보기, 학교·지역 이름 찾기, 칩 줄 — 를 그린다. */
'use client';

import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';
import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

import { useNoticeFilter } from '@/app/(workspace)/work/_hooks/use-notice-filter';
import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { Refreshing } from '@/app/(workspace)/work/_components/read-face';
import { EVERY_NOTICE, hasConditions } from '@/app/(workspace)/work/_utils/notice-search';
import { useSearchText } from '../hooks/use-search-text';
import { widenedForNoRecord } from '../utils/present-chips';
import { namePicks } from '../utils/present-name-picks';
import { ChipRow } from './chip-row';
import { HeldCount } from './held-count';
import { IncludeChips, NoticeChips } from './notice-chips';
import { NoticeSearchBox } from './notice-search-box';

export function NoticeTools({ pickArea }: { readonly pickArea?: ReactNode }) {
  const { search, change, clear } = useNoticeSearch();
  const filter = useNoticeFilter();
  const summary = useNoticeSummary();
  const written = useSearchText(search.q, (q) => change({ q }));
  const picks =
    summary.kind === 'ready'
      ? namePicks(written.text, summary.value.basis.catalog, AUCTION_ITEM_ATOMS)
      : [];
  const widened = summary.kind === 'ready' && widenedForNoRecord(summary.value);
  return (
    <>
      <header data-slot='notices-head'>
        <h3>
          마감 순{' '}
          {summary.kind === 'ready' ? (
            <HeldCount
              count={formatCount(summary.value.total)}
              most={formatCount(Math.max(summary.value.open.total, summary.value.total))}
              aria-busy={summary.refreshing}
              className='transition-opacity aria-busy:opacity-60'
            />
          ) : null}
        </h3>
        {widened ? <p data-slot='notices-basis'>전국 공고</p> : null}
        {summary.kind === 'ready' ? (
          <Refreshing active={summary.refreshing}>
            {summary.value.total < summary.value.open.total ? (
              <Button
                variant='ghost'
                data-slot='notices-every'
                className='h-9 px-2 text-label text-brand-strong'
                onClick={() => {
                  written.reset();
                  change(EVERY_NOTICE);
                }}
              >
                전체 {formatCount(summary.value.open.total)} 보기
              </Button>
            ) : null}
            <IncludeChips summary={summary.value} onChange={change} />
          </Refreshing>
        ) : null}
        <NoticeSearchBox
          search={written}
          picks={picks}
          onPick={({ patch }) => {
            written.reset();
            change(patch);
          }}
        />
      </header>
      <div data-slot='notices-conditions'>
        <ChipRow>
          {summary.kind === 'ready' ? (
            <Refreshing active={summary.refreshing}>
              {widened ? pickArea : null}
              <NoticeChips summary={summary.value} onChange={change} />
            </Refreshing>
          ) : null}
          {/* 거름까지 못 읽었으면 아래 목록이 실패를 말한다. 건수만 못 읽었을 때 여기서 말한다. */}
          {filter.kind === 'ready' && summary.kind === 'failed' ? (
            <>
              <p data-slot='card-note'>조건별 건수를 불러오지 못했어요</p>
              <Button variant='neutral' onClick={summary.retry}>
                다시 시도
              </Button>
            </>
          ) : null}
        </ChipRow>
        {/* 칩을 덮지 않게 줄 밖에 두고 자리를 늘 비워 둔다. */}
        <div data-slot='notices-clear'>
          {hasConditions(search) ? (
            <Button
              variant='neutral'
              className='px-2 max-lg:h-11'
              aria-label='조건 초기화'
              onClick={() => {
                written.reset();
                clear();
              }}
            >
              초기화
            </Button>
          ) : null}
        </div>
      </div>
    </>
  );
}
