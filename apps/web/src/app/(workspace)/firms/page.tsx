/**
 * @module 책임: 업체 찾기 route(`/firms?q=`)에서 업체 화면 플래그를 보고(닫혔으면 없는 화면), 주소의 검색어·커서로 업체 찾기를 Suspense 안에서
 * 조립해 화면에 넘긴다(#1005).
 */
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { searchFirmsFromServer } from '@/api/firms/server';
import { firmPagesOpen } from '@/shared/lib/firm-pages';
import { constructMetadata } from '@/shell/site/metadata';

import { SearchScreen } from './_search/components/search-screen';
import { FirmSearchScreenSkeleton } from './_components/firm-search-screen-skeleton';
import { loadFirmSearch } from './load-firm-search';

export const metadata = constructMetadata({ title: '업체 찾기' });

async function FirmSearchLoader({ searchParams }: PageProps<'/firms'>) {
  const { q, cursor } = await searchParams;
  // 플래그는 searchParams를 기다린 뒤(요청 시점)에 읽는다 — build 때 굳지 않고 배포 설정만으로 열고 닫는다.
  if (!firmPagesOpen()) notFound();
  const view = await loadFirmSearch({ q, cursor, search: searchFirmsFromServer });
  return <SearchScreen view={view} />;
}

// searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function FirmSearchPage(props: PageProps<'/firms'>) {
  return (
    <Suspense fallback={<FirmSearchScreenSkeleton />}>
      <FirmSearchLoader {...props} />
    </Suspense>
  );
}
