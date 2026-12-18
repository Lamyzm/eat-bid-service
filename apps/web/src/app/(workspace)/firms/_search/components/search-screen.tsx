/**
 * @module 책임: 업체 찾기 화면 — 판 하나 안에 제목·찾기 칸, 그 아래 상태 하나(답 상자·조건 칩·결과 표, 또는 빈·짧음·이용권 없음·횟수 다 씀·결과
 * 없음) — 를 고른다(시안 core9 firm-search: 판 하나, 찾기 칸 → 찾은 수 → 조건 단추 → 표).
 */
import type { FirmSearchView } from '@/app/(workspace)/firms/load-firm-search';
import { FirmsFrame } from '@/app/(workspace)/firms/_components/firms-frame';
import { SearchBoard } from '@/app/(workspace)/firms/_components/search-board';
import { SearchForm } from './search-form';
import { SearchResults } from './search-results';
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
      // 검색어나 쪽이 바뀌면 조건을 새로 시작한다 — 주소만 바뀌는 이동은 컴포넌트를 다시 붙이지 않아 앞 조건이 남는다.
      return (
        <SearchResults
          key={`${view.q}:${view.results.rows[0]?.key ?? ''}`}
          q={view.q}
          results={view.results}
        />
      );
  }
}

export function SearchScreen({ view }: { readonly view: FirmSearchView }) {
  return (
    <FirmsFrame width='flow' slot='firm-search-screen' heading={null}>
      <SearchBoard form={<SearchForm q={view.q} />}>
        <Body view={view} />
      </SearchBoard>
    </FirmsFrame>
  );
}
