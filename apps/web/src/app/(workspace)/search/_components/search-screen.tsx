/** @module 책임: 검색 화면의 갈래(검색어 없음·읽기 실패·찾은 결과)를 고르고 찾은 결과의 탭 줄과 표를 배치한다. */
import Link from 'next/link';

import { cn } from '@/shared/lib/cn';
import { formatCount } from '@/shared/lib/number-format';
import { EmptyState, ReadFailure } from '@/shared/ui/empty-state';

import { ResultTable } from '../_results/components/result-table';
import type { SearchPageView } from '../load-search-page';
import { SearchFrame } from './search-frame';

export function SearchScreen({ view }: { readonly view: SearchPageView }) {
  switch (view.kind) {
    case 'blank':
      return (
        <SearchFrame title='찾기'>
          <EmptyState title='위 검색 칸에 학교 이름, 참가제한지역, 공고번호를 두 글자 이상 적어 주세요' />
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
            <EmptyState title={`‘${view.q}’에 맞는 학교·지역·공고가 없어요`} />
          ) : (
            <section
              aria-labelledby='search-title'
              className='grid gap-3 rounded-panel bg-card px-7 py-5'
            >
              <ResultTable table={view.table} />
              {view.hidden === null ? null : (
                <p className='text-label text-ink-2'>
                  {formatCount(view.hidden, '줄')}은 더 보이지 않아요. 더 길게 적으면 좁혀져요.
                </p>
              )}
            </section>
          )}
        </SearchFrame>
      );
  }
}
