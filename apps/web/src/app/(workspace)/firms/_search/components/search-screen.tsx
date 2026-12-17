/**
 * @module 책임: 업체 찾기 화면 — 제목·찾기 칸 아래 상태 하나(답 상자와 결과 표, 또는 빈·짧음·이용권 없음·횟수 다 씀·결과 없음) — 를 고른다.
 */
import type { FirmSearchView } from '@/app/(workspace)/firms/load-firm-search';
import { FirmsFrame, FirmsTitle } from '@/app/(workspace)/firms/_components/firms-frame';
import { FirmResultsTable } from './firm-results-table';
import { SearchAnswer } from './search-answer';
import { SearchForm } from './search-form';
import { SearchState } from './search-states';

function Body({ view }: { readonly view: FirmSearchView }) {
  switch (view.kind) {
    case 'idle':
    case 'short':
    case 'no-pass':
    case 'limit':
      return <SearchState kind={view.kind} q={view.q} />;
    case 'ready':
      if (view.results.empty) return <SearchState kind='none' q={view.q} />;
      return (
        <>
          <SearchAnswer q={view.q} results={view.results} />
          <FirmResultsTable results={view.results} />
        </>
      );
  }
}

export function SearchScreen({ view }: { readonly view: FirmSearchView }) {
  return (
    <FirmsFrame width='flow' slot='firm-search-screen' heading={<FirmsTitle>업체 찾기</FirmsTitle>}>
      <SearchForm q={view.q} />
      <Body view={view} />
    </FirmsFrame>
  );
}
