/** @module 책임: 목록 판의 머리 — 목록의 이름과 수, `조건` 판, 칸 색의 범례 — 를 그리고 그 아래에 걸려 있는 거름의 줄을 놓는다. */
'use client';

import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';
import type { ReactNode } from 'react';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { MarkLegend } from '@/app/(workspace)/work/_components/mark-legend';
import {
  focusNoticesHeading,
  NOTICES_HEADING
} from '@/app/(workspace)/work/_utils/notices-heading';
import { hasConditions } from '@/entities/open-notice/utils/notice-search';
import { RECOMMENDED_NAME } from '@/entities/value-method/utils/recommended-name';
import { useShownBusinesses } from '@/app/(workspace)/work/_hooks/use-notice-own';
import { useSearchText } from '../hooks/use-search-text';
import { listName, optionChips, widenedByChoice } from '../utils/present-chips';
import { namePicks } from '../utils/present-name-picks';
import { HeldCount } from './held-count';
import { MoreConditions } from './more-conditions';
import { NoticeConditions } from './notice-conditions';
import { NoticeSearchBox } from './notice-search-box';

const LEGEND = [
  ['entered', '넣음'],
  ['offer', RECOMMENDED_NAME]
] as const;

export function NoticeTools({ pickArea }: { readonly pickArea?: ReactNode }) {
  const { search, change, clear } = useNoticeSearch();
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
            // 거름을 바꾼 뒤의 공고 수를 읽기 도구도 듣는다.
            <span role='status' aria-busy={refreshing}>
              {listName(summary)}{' '}
              <HeldCount
                // 이름은 누르는 즉시 새 거름을 따른다. 앞 거름의 수를 그 옆에 두면 틀린 건수가 된다.
                count={refreshing ? '' : formatCount(summary.total)}
                most={formatCount(Math.max(summary.open.total, summary.total))}
              />
            </span>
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
            data-slot='notices-reset'
            className='h-8 px-2 text-label text-ink-2 max-lg:h-11'
            aria-label='조건 초기화'
            onClick={toFirst}
          >
            초기화
          </Button>
        ) : null}
      </header>
      {/* 공고가 없으면 색으로 말하는 칸도 없다. */}
      {firms > 1 && summary?.total !== 0 ? <MarkLegend marks={LEGEND} /> : null}
      <NoticeConditions pickArea={pickArea} onReset={written.reset} />
    </>
  );
}
