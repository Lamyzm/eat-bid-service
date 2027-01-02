/** @module 책임: 업체 한 곳 route에서 주소의 업체 번호로 운영 판·통화 재료·전화번호·12달 최근 본 업체를 서버에서 함께 읽어 화면을 먼저 그리고, 느린 장부는 장부 판의 Suspense에서 따로 기다린다(#712·#1176·#1735). */
import { systemClock, Temporal } from '@eatbid/domain';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';

import { getOperatorCallSheetFromServer } from '@/api/operator-calls/server';
import type { OperatorFirmLedgerRead } from '@/api/operator';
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
import { LedgerSkeleton } from './_firm/components/ledger-skeleton';
import { LedgerTable } from './_firm/components/ledger-table';
import { readRecentLedger } from './_firm/utils/recent-ledger';
import { isSupplierPartyId } from './_utils/supplier-party-id';
import { loadRecentFirmChips } from './load-recent-firms';

export const metadata = constructMetadata({ title: '업체' });

type Props = PageProps<'/admin/firms/[supplierPartyId]'>;

/** 읽지 못하면 null이다. 장부 판만 실패를 말하고 나머지 화면은 그대로 선다. */
function readLedger(supplierPartyId: string): Promise<OperatorFirmLedgerRead | null> {
  const month = systemClock.now().toZonedDateTimeISO('Asia/Seoul').toPlainDate().toPlainYearMonth();
  // 표는 계산식 값을 쓰지 않아 서버가 셈하지 않게 한다.
  return readRecentLedger(
    (window) => getOperatorFirmLedgerFromServer({ supplierPartyId, ...window, formula: 'skip' }),
    month
  ).catch(() => null);
}

interface LedgerSlotProps {
  readonly supplierPartyId: string;
  readonly ledger: Promise<OperatorFirmLedgerRead | null>;
  /** 통화 재료의 오늘(KST)이다. */
  readonly today: string;
}

async function LedgerSlot({ supplierPartyId, ledger, today }: LedgerSlotProps) {
  return (
    <LedgerTable
      supplierPartyId={supplierPartyId}
      ledger={await ledger}
      today={Temporal.PlainDate.from(today)}
    />
  );
}

async function FirmLoader({ params }: Props) {
  const { supplierPartyId } = await params;
  if (!isSupplierPartyId(supplierPartyId)) notFound();
  // 장부도 함께 묻기 시작하되 기다리지 않는다. 장부나 번호만 실패하면 나머지는 그대로 서고 그 자리에서 실패를 말한다.
  const ledger = readLedger(supplierPartyId);
  const [read, sheet, phones, recent] = await Promise.all([
    getOperatorFirmFromServer(supplierPartyId),
    getOperatorCallSheetFromServer(supplierPartyId),
    getOperatorFirmPhonesFromServer(supplierPartyId).catch(() => null),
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
      ledger={
        <Suspense fallback={<LedgerSkeleton supplierPartyId={supplierPartyId} />}>
          <LedgerSlot
            supplierPartyId={supplierPartyId}
            ledger={ledger}
            today={sheet.response.today}
          />
        </Suspense>
      }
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
