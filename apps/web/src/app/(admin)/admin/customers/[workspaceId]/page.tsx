/** @module 책임: 고객 한 명 route에서 주소의 고객 번호로 고객 요약과 이용권 판을 서버에서 읽고, Suspense 안에서 화면을 조립한다. */
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getOperatorCustomerFromServer } from '@/api/operator/server';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { CustomerScreen } from './_customer/components/customer-screen';
import { CustomerScreenSkeleton } from './_components/customer-screen-skeleton';
import { constructMetadata } from '@/shell/site/metadata';

export const metadata = constructMetadata({ title: '고객' });

type Props = PageProps<'/admin/customers/[workspaceId]'>;

/** 주소의 고객 번호는 선행 0 없는 양의 정수 글자만 받는다(ADR 0018). 아니면 없는 고객이다. */
const WORKSPACE_ID = /^[1-9]\d{0,18}$/u;

async function CustomerLoader({ params }: Props) {
  const { workspaceId } = await params;
  if (!WORKSPACE_ID.test(workspaceId)) notFound();
  const read = await getOperatorCustomerFromServer(workspaceId);
  if (read.kind === 'not-found') notFound();
  if (read.kind === 'forbidden') {
    return (
      <PageFrame width='wide' labelledBy='customer-title' slot='admin-customer'>
        <PageHeader id='customer-title' title='고객' />
        <p className='text-body text-ink-2'>이 화면을 볼 권한이 없어요</p>
      </PageFrame>
    );
  }
  return (
    <CustomerScreen customer={read.customer} board={read.pass} contactPhone={read.contactPhone} />
  );
}

export default function CustomerPage(props: Props) {
  return (
    <Suspense fallback={<CustomerScreenSkeleton />}>
      <CustomerLoader {...props} />
    </Suspense>
  );
}
