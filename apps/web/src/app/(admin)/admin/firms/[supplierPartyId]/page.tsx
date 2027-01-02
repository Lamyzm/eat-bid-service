/** @module 책임: 업체 한 곳 route에서 주소의 업체 번호로 운영 판·통화 재료·전화번호·12달 장부·최근 본 업체를 서버에서 함께 읽고, Suspense 안에서 화면을 조립한다(#712·#1176). */
import { systemClock } from '@eatbid/domain';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getOperatorCallSheetFromServer } from '@/api/operator-calls/server';
import {
  getOperatorFirmFromServer,
  getOperatorFirmLedgerFromServer,
  getOperatorFirmPhonesFromServer
} from '@/api/operator/server';
import { PageFrame, PageHeader } from '@/shared/ui/page-frame';
import { constructMetadata } from '@/shell/site/metadata';

import { FirmBrowseBar } from './_browse/components/firm-browse-bar';
import { FirmScreenSkeleton } from './_components/firm-screen-skeleton';
import { FirmScreen } from './_firm/components/firm-screen';
import { isSupplierPartyId } from './_utils/supplier-party-id';
import { loadRecentFirmChips } from './load-recent-firms';

export const metadata = constructMetadata({ title: '업체' });

type Props = PageProps<'/admin/firms/[supplierPartyId]'>;

/** 장부 창은 이번 달을 포함한 KST 12달이다(함께 넣은 고객과 같은 창). */
function lastTwelveMonths() {
  const month = systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate().toPlainYearMonth();
  return { fromMonth: month.subtract({ months: 11 }).toString(), throughMonth: month.toString() };
}

async function FirmLoader({ params }: Props) {
  const { supplierPartyId } = await params;
  if (!isSupplierPartyId(supplierPartyId)) notFound();
  // 장부는 무거운 조회라 운영 판과 함께 묻는다. 장부나 번호만 실패하면 나머지는 그대로 서고 그 자리에서 실패를 말한다.
  const [read, sheet, phones, ledger, recent] = await Promise.all([
    getOperatorFirmFromServer(supplierPartyId),
    getOperatorCallSheetFromServer(supplierPartyId),
    getOperatorFirmPhonesFromServer(supplierPartyId).catch(() => null),
    getOperatorFirmLedgerFromServer({ supplierPartyId, ...lastTwelveMonths() }).catch(() => null),
    loadRecentFirmChips()
  ]);
  if (read.kind === 'not-found' || sheet.kind === 'not-found') notFound();
  if (read.kind === 'forbidden' || sheet.kind === 'forbidden') {
    return (
      <PageFrame width='flow' labelledBy='firm-title' slot='admin-firm'>
        <PageHeader id='firm-title' title='업체' />
        <p className='text-body text-ink-2'>이 화면을 볼 권한이 없어요</p>
      </PageFrame>
    );
  }
  return (
    <FirmScreen
      firm={read.response}
      sheet={sheet.response}
      phones={phones}
      ledger={ledger}
      tools={<FirmBrowseBar recent={recent} currentFirmId={supplierPartyId} screen='firm' />}
    />
  );
}

export default function FirmPage(props: Props) {
  return (
    <Suspense fallback={<FirmScreenSkeleton />}>
      <FirmLoader {...props} />
    </Suspense>
  );
}
