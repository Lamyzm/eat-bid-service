/** @module 책임: 표 판의 머리 — 이 조건의 공고 수, 조건 지우기, 학교·지역 이름 찾기, 칩 줄 — 를 그린다. */
'use client';

import { AUCTION_ITEM_ATOMS } from '@eatbid/contracts/api/v1/auctions';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { useNoticeSummary } from '@/app/(workspace)/work/_hooks/use-notice-summary';
import { Refreshing } from '@/app/(workspace)/work/_components/read-face';
import { hasConditions } from '@/app/(workspace)/work/_utils/notice-search';
import { useSearchText } from '../hooks/use-search-text';
import { namePicks } from '../utils/present-name-picks';
import { IncludeChips, NoticeChips } from './notice-chips';
import { NoticeSearchBox } from './notice-search-box';

export function NoticeTools() {
  const { search, change, clear } = useNoticeSearch();
  const summary = useNoticeSummary();
  const written = useSearchText(search.q, (q) => change({ q }));
  const picks =
    summary.kind === 'ready'
      ? namePicks(written.text, summary.value.basis.catalog, AUCTION_ITEM_ATOMS)
      : [];
  return (
    <>
      <header data-slot='notices-head'>
        <h3>
          마감 순
          {summary.kind === 'ready' ? <span> {formatCount(summary.value.total)}</span> : null}
        </h3>
        {summary.kind === 'ready' ? (
          <IncludeChips summary={summary.value} onChange={change} />
        ) : null}
        {hasConditions(search) ? (
          <Button variant='ghost' interaction='quiet' data-slot='notices-clear' onClick={clear}>
            조건 지우기
          </Button>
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
      <div data-slot='notices-chips' role='group' aria-label='조건'>
        {summary.kind === 'ready' ? (
          <Refreshing active={summary.refreshing}>
            <NoticeChips summary={summary.value} onChange={change} />
          </Refreshing>
        ) : null}
      </div>
    </>
  );
}
