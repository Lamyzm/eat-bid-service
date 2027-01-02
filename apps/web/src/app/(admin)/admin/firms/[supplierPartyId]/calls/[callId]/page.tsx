/** @module 책임: 통화 route에서 업체의 통화 재료와 통화 대본을 서버에서 함께 읽고, Suspense 안에서 통화 화면을 조립한다(#1693). */
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import {
  getOperatorCallScriptFromServer,
  getOperatorCallSheetFromServer
} from '@/api/operator-calls/server';
import { isSupplierPartyId } from '@/app/(admin)/admin/firms/[supplierPartyId]/_utils/supplier-party-id';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { constructMetadata } from '@/shell/site/metadata';

import { CallScreen } from './_components/call-screen';
import { CallScreenSkeleton } from './_components/call-screen-skeleton';
import { isCallId } from './_utils/call-id';

export const metadata = constructMetadata({ title: '통화' });

type Props = PageProps<'/admin/firms/[supplierPartyId]/calls/[callId]'>;

async function CallLoader({ params }: Props) {
  const { supplierPartyId, callId } = await params;
  if (!isSupplierPartyId(supplierPartyId) || !isCallId(callId)) notFound();
  const [sheet, script] = await Promise.all([
    getOperatorCallSheetFromServer(supplierPartyId),
    getOperatorCallScriptFromServer()
  ]);
  if (sheet.kind === 'not-found') notFound();
  if (sheet.kind === 'forbidden' || script.kind === 'forbidden') {
    return (
      <PageFrame width='flow' labelledBy='call-title' slot='admin-call'>
        <PageHeader id='call-title' title='통화' />
        <p className='text-body text-ink-2'>이 화면을 볼 권한이 없어요</p>
      </PageFrame>
    );
  }
  return (
    <CallScreen callId={callId} sheet={sheet.response} script={script.current?.script ?? null} />
  );
}

export default function CallPage(props: Props) {
  return (
    <Suspense fallback={<CallScreenSkeleton />}>
      <CallLoader {...props} />
    </Suspense>
  );
}
