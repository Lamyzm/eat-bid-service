/**
 * @module 책임: 업체 한 곳 화면에서 연락에 쓰는 판들(전화번호, 연락 기록, 전화하지 않을 업체, 우리 고객과 같은 공고에 넣은 고객)을 폭에 따라 한 열에서 세 열까지 놓는다(admin-ia spec §1.4,
 * #712, #1689). 전화하지 않을 업체로 표시하면 연락 기록 판의 날 칸이 닫히므로 두 판이 같은 운영 판 캐시를 읽는다.
 */
'use client';

import { Temporal } from '@eatbid/domain';

import type { OperatorFirmV1Response } from '@/api/operator';
import type { OperatorCallSheetV1Response } from '@/api/operator-calls';
import { NoteBoard } from '@/app/(admin)/admin/_notes/components/note-board';
import { firmName } from '@/capabilities/operator-firm-browse';

import { useCallSheet } from '../hooks/use-call-sheet';
import { useFirm } from '../hooks/use-firm';
import { phoneSearchOf } from '../utils/phone-search';
import { declineStanding } from '../utils/present-firm';
import { DeclinePanel } from './decline-panel';
import { FirmSharedPanel } from './firm-shared-panel';
import { OurCustomersPanel } from './our-customers-panel';
import { PhonePanel } from './phone-panel';

interface FirmOperationsProps {
  readonly initialFirm: OperatorFirmV1Response;
  readonly initialSheet: OperatorCallSheetV1Response;
}

export function FirmOperations({ initialFirm, initialSheet }: FirmOperationsProps) {
  const firm = useFirm(initialFirm);
  const sheet = useCallSheet(initialSheet);
  const today = Temporal.PlainDate.from(sheet.today);
  const { supplierPartyId } = firm.firm;
  const declined = declineStanding(firm.decline.changes).kind === 'on';

  return (
    <div className='@container/ops'>
      {/* 연락 기록이 길어져도 옆 판들이 벌어지지 않게 마지막 행만 늘어난다. */}
      <div className='grid gap-3 @xl/ops:grid-cols-2 @xl/ops:grid-rows-[auto_auto_1fr] @6xl/ops:grid-cols-3 @6xl/ops:grid-rows-[auto_1fr]'>
        <PhonePanel
          supplierPartyId={supplierPartyId}
          phone={sheet.firm.phone}
          search={phoneSearchOf(firm, sheet)}
        />
        <div className='min-w-0 @xl/ops:col-start-2 @xl/ops:row-span-3 @xl/ops:row-start-1 @6xl/ops:row-span-2 @6xl/ops:row-start-1'>
          <NoteBoard target={{ kind: 'firm', supplierPartyId }} followUpClosed={declined} />
        </div>
        <div className='min-w-0 @xl/ops:col-start-1 @xl/ops:row-start-2'>
          <DeclinePanel
            supplierPartyId={supplierPartyId}
            changes={firm.decline.changes}
            today={today}
          />
        </div>
        <div className='grid min-w-0 content-start gap-3 @xl/ops:col-start-1 @xl/ops:row-start-3 @6xl/ops:col-start-3 @6xl/ops:row-span-2 @6xl/ops:row-start-1'>
          <OurCustomersPanel customers={firm.ourCustomers} count={firm.ourCustomerCount} />
          <FirmSharedPanel
            supplierPartyId={supplierPartyId}
            firmName={firmName(firm.firm)}
            today={today}
          />
          {firm.valueCheckReason === null ? null : (
            <p className='rounded-panel bg-panel px-4 py-3 text-body'>
              <span className='text-ink-3'>업체 점검 대상 · </span>
              {firm.valueCheckReason}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
