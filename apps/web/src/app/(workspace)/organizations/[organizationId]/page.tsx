/**
 * @module 책임: 학교 route에서 주소의 숫자 기관 ID와 고른 사업장을 읽고, 등록 사업장과 기관별 공고 장부 조회를 Suspense 안에서 조립한다.
 * 없는 학교는 `notFound()`로 보낸다.
 */
import { notFound } from 'next/navigation';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import {
  getOrganizationAuctionLedgerFromServer,
  listMyBusinessesFromServer
} from '@/api/account/server';

import { SchoolScreen } from './_components/school-screen';
import { SchoolScreenSkeleton } from './_components/school-screen-skeleton';
import { schoolSearchParsers } from './_utils/school-search';
import { loadSchoolPage } from './load-school-page';
import { constructMetadata } from '@/shell/site/metadata';

export const metadata = constructMetadata({ title: '학교' });

type Props = PageProps<'/organizations/[organizationId]'>;
const loadSearch = createLoader(schoolSearchParsers);

async function SchoolLoader({ params, searchParams }: Props) {
  const [{ organizationId }, search] = await Promise.all([params, loadSearch(searchParams)]);
  const view = await loadSchoolPage({
    organizationId,
    search,
    readBusinesses: listMyBusinessesFromServer,
    readLedger: getOrganizationAuctionLedgerFromServer
  });
  if (view.kind === 'not-found') notFound();
  return <SchoolScreen view={view} />;
}

// params·searchParams를 page 최상위에서 await하면 static shell이 사라진다(ADR 0028). Suspense 안 loader에서만 읽는다.
export default function SchoolPage(props: Props) {
  return (
    <Suspense fallback={<SchoolScreenSkeleton />}>
      <SchoolLoader {...props} />
    </Suspense>
  );
}
