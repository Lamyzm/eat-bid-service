/** @module 책임: 검색 화면의 갈래(검색어 없음·읽기 실패·찾은 결과)를 고르고 찾은 결과의 탭 줄과 표를 배치한다. */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import { ResultTable } from '../_results/components/result-table';
import type { SearchPageView } from '../load-search-page';
import { SearchFrame } from './search-frame';

/** 표를 감싼 구역의 이름이다. 화면 제목과 같은 이름의 구역이 둘 서지 않게 고른 탭(`학교 23곳`)으로 부른다. */
function currentTabName(tabs: Extract<SearchPageView, { kind: 'found' }>['tabs']): string {
  const tab = tabs.find((each) => each.current);
  return tab === undefined ? '찾은 결과' : `${tab.label} ${tab.count}`;
}

export function SearchScreen({ view }: { readonly view: SearchPageView }) {
  switch (view.kind) {
    case 'blank':
      return (
        <SearchFrame title='찾기'>
          <EmptyState title='학교 이름, 지역, 공고번호로 찾아보세요' />
        </SearchFrame>
      );
    case 'read-failed':
      return (
        <SearchFrame title={`‘${view.q}’ 검색 결과`}>
          <ReadFailure subject='검색 결과' />
        </SearchFrame>
      );
    case 'found':
      return (
        <SearchFrame title={`‘${view.q}’ 검색 결과`}>
          {view.tabs.length === 0 ? null : (
            <nav aria-label='찾은 종류' className='flex flex-wrap gap-1 border-b border-line'>
              {view.tabs.map((tab) => (
                <Link
                  key={tab.kind}
                  href={tab.href}
                  aria-current={tab.current ? 'page' : undefined}
                  className={cn(
                    '-mb-px inline-flex h-11 items-center gap-1.5 border-b-2 px-3.5 text-body',
                    tab.current
                      ? 'border-foreground font-bold text-foreground'
                      : 'border-transparent font-semibold text-ink-2 hover:text-foreground'
                  )}
                >
                  {tab.label}
                  <span className='text-label font-semibold text-ink-3 tabular-nums'>
                    {tab.count}
                  </span>
                </Link>
              ))}
            </nav>
          )}
          {view.note === null ? null : <p className='text-label text-ink-2'>{view.note}</p>}
          {view.table === null || view.table.rows.length === 0 ? (
            <EmptyState title={`‘${view.q}’ 검색 결과가 없어요`} />
          ) : (
            <section
              aria-label={currentTabName(view.tabs)}
              className='grid gap-3 rounded-panel bg-card px-7 py-5'
            >
              <ResultTable table={view.table} query={view.q} />
              {view.hidden === null ? null : (
                <p className='text-label text-ink-2'>
                  결과가 많아 일부만 보여요. 검색어를 더 자세히 입력해 주세요.
                </p>
              )}
            </section>
          )}
        </SearchFrame>
      );
  }
}
