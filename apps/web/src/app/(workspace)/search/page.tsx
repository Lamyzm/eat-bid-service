/**
 * @module 책임: 검색 화면 route에서 주소의 검색어와 탭을 읽고 머리 검색 조회를 Suspense 안에서 조립한다(#321).
 */
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import { searchDirectoryFromServer } from '@/api/directory/server';
import { constructMetadata } from '@/shell/site/metadata';

import { SearchScreen } from './_components/search-screen';
import { SearchScreenSkeleton } from './_components/search-screen-skeleton';
import { searchPageParsers } from './_utils/search-search';
import { loadSearchPage } from './load-search-page';

export const metadata = constructMetadata({ title: '찾기' });

type Props = PageProps<'/search'>;
const loadSearch = createLoader(searchPageParsers);

async function SearchLoader({ searchParams }: Props) {
  const search = await loadSearch(searchParams);
  const view = await loadSearchPage({ search, read: searchDirectoryFromServer });
  return <SearchScreen view={view} />;
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function SearchPage(props: Props) {
  return (
    <Suspense fallback={<SearchScreenSkeleton />}>
      <SearchLoader {...props} />
    </Suspense>
  );
}
