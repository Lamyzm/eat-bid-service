/** @module 책임: 값 배정 route에서 주소의 탭과 거르기를 읽어 달 집계와, 공고 탭이면 첫 공고까지 서버에서 읽고 화면을 조립한다(#1395). */
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import {
  getOperatorValueOrderBoardFromServer,
  listFirstOperatorValueOrderNoticesFromServer
} from '@/api/operator/server';
import { constructMetadata } from '@/shell/site/metadata';

import { ValueOrdersScreen } from './_board/components/value-orders-screen';
import { ValueOrdersScreenSkeleton } from './_components/value-orders-screen-skeleton';
import { boardInputOf, noticesInputOf, valueOrderSearchParsers } from './_utils/value-order-search';

export const metadata = constructMetadata({ title: '값 배정' });

type Props = PageProps<'/admin/value-orders'>;
const loadSearch = createLoader(valueOrderSearchParsers);

async function ValueOrdersLoader({ searchParams }: Props) {
  const search = await loadSearch(searchParams);
  const [board, notices] = await Promise.all([
    getOperatorValueOrderBoardFromServer(boardInputOf(search)),
    search.tab === 'notice'
      ? listFirstOperatorValueOrderNoticesFromServer(noticesInputOf(search))
      : null
  ]);
  return (
    <NuqsAdapter>
      <ValueOrdersScreen initialSearch={search} initialBoard={board} initialNotices={notices} />
    </NuqsAdapter>
  );
}

export default function ValueOrdersPage(props: Props) {
  return (
    <Suspense fallback={<ValueOrdersScreenSkeleton />}>
      <ValueOrdersLoader {...props} />
    </Suspense>
  );
}
