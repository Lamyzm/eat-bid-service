/** @module 책임: 고객 목록 route에서 주소의 거르기·정렬·쪽을 읽어 첫 쪽과 체험 계정의 번호를 서버에서 읽고, Suspense 안에서 목록 화면을 조립한다. */
import { NuqsAdapter } from 'nuqs/adapters/next/app';
import { createLoader } from 'nuqs/server';
import { Suspense } from 'react';

import {
  getOperatorTrialAccountFromServer,
  listOperatorCustomersFromServer
} from '@/api/operator/server';
import { CustomersScreen } from './_list/components/customers-screen';
import { CustomersScreenSkeleton } from './_components/customers-screen-skeleton';
import { customerSearchParsers, normalizePage } from './_utils/customer-search';
import { constructMetadata } from '@/shell/site/metadata';

export const metadata = constructMetadata({ title: '고객' });

type Props = PageProps<'/admin/customers'>;
const loadSearch = createLoader(customerSearchParsers);

async function CustomersLoader({ searchParams }: Props) {
  const parsed = await loadSearch(searchParams);
  const search = { ...parsed, page: normalizePage(parsed.page) };
  const [initial, trialWorkspaceId] = await Promise.all([
    listOperatorCustomersFromServer(search),
    getOperatorTrialAccountFromServer()
  ]);
  return (
    <NuqsAdapter>
      <CustomersScreen
        initial={initial}
        initialSearch={search}
        trialWorkspaceId={trialWorkspaceId}
      />
    </NuqsAdapter>
  );
}

export default function CustomersPage(props: Props) {
  return (
    <Suspense fallback={<CustomersScreenSkeleton />}>
      <CustomersLoader {...props} />
    </Suspense>
  );
}
