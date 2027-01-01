/** @module 책임: 거른 공고가 없을 때 목록 자리의 한 줄과, 목록을 넓히는 두 단추 — 처음 거름과 전체 — 를 그린다. */
'use client';

import { formatCount } from '@/shared/lib/number-format';
import { Button } from '@/shared/ui/button';

import { NoNotices } from '@/app/(workspace)/work/_components/no-notices';
import { useNoticeFilter } from '@/app/(workspace)/work/_hooks/use-notice-filter';
import { useNoticeSearch } from '@/app/(workspace)/work/_hooks/use-notice-search';
import { focusNoticesHeading } from '@/app/(workspace)/work/_utils/notices-heading';
import { EVERY_NOTICE } from '@/entities/open-notice/utils/notice-search';

export function NoMatches() {
  const { change, clear } = useNoticeSearch();
  const state = useNoticeFilter();
  if (state.kind !== 'ready') return <NoNotices />;
  const { open, areas, basis } = state.value;
  return (
    <div data-slot='no-matches'>
      <NoNotices />
      {open.total === 0 ? null : (
        <p>
          {areas.kind !== 'recent' && basis.recent.length > 0 ? (
            <Button
              variant='neutral'
              className='h-10 px-4 max-lg:h-11'
              onClick={() => {
                focusNoticesHeading();
                clear();
              }}
            >
              최근 넣은 지역 보기
            </Button>
          ) : null}
          <Button
            variant='neutral'
            className='h-10 px-4 max-lg:h-11'
            onClick={() => {
              focusNoticesHeading();
              change(EVERY_NOTICE);
            }}
          >
            전체 {formatCount(open.total)} 보기
          </Button>
        </p>
      )}
    </div>
  );
}
