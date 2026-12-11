/** @module 책임: 업체 한 곳 route에서 주소의 업체 번호로 운영 판과 12달 장부를 서버에서 함께 읽고, Suspense 안에서 화면을 조립한다(#712). */
import { systemClock } from '@eatbid/domain';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getOperatorFirmFromServer, getOperatorFirmLedgerFromServer } from '@/api/operator/server';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { constructMetadata } from '@/shell/site/metadata';

import { FirmScreenSkeleton } from './_components/firm-screen-skeleton';
import { FirmScreen } from './_firm/components/firm-screen';

export const metadata = constructMetadata({ title: '업체' });

type Props = PageProps<'/admin/firms/[supplierPartyId]'>;

/** 주소의 업체 번호는 선행 0 없는 양의 정수 글자만 받는다(ADR 0018). 아니면 없는 업체다. */
const SUPPLIER_PARTY_ID = /^[1-9]\d{0,18}$/u;

/** 장부 창은 이번 달을 포함한 KST 12달이다(함께 넣은 고객과 같은 창). */
function lastTwelveMonths() {
  const month = systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate().toPlainYearMonth();
  return { fromMonth: month.subtract({ months: 11 }).toString(), throughMonth: month.toString() };
}

async function FirmLoader({ params }: Props) {
  const { supplierPartyId } = await params;
  if (!SUPPLIER_PARTY_ID.test(supplierPartyId)) notFound();
  // 장부는 무거운 조회라 운영 판과 함께 묻는다. 장부만 실패하면 운영 판은 그대로 서고 장부 자리에서 실패를 말한다.
  const [read, ledger] = await Promise.all([
    getOperatorFirmFromServer(supplierPartyId),
    getOperatorFirmLedgerFromServer({ supplierPartyId, ...lastTwelveMonths() }).catch(() => null)
  ]);
  if (read.kind === 'not-found') notFound();
  if (read.kind === 'forbidden') {
    return (
      <PageFrame width='wide' labelledBy='firm-title' slot='admin-firm'>
        <PageHeader id='firm-title' title='업체' />
        <p className='text-body text-ink-2'>이 화면을 볼 권한이 없어요</p>
      </PageFrame>
    );
  }
  return <FirmScreen firm={read.response} ledger={ledger} />;
}

export default function FirmPage(props: Props) {
  return (
    <Suspense fallback={<FirmScreenSkeleton />}>
      <FirmLoader {...props} />
    </Suspense>
  );
}
