/**
 * @module 책임: 업체 한 곳 화면 오른쪽 운영 판을 spec 순서(우리 고객 · 함께 넣은 고객 · 연락 기록 · 영업 안 함 · 전화번호 · 업체 점검 사유)로
 * 쌓는다(admin-ia spec §1.4, #712). `영업 안 함` 지금 값이 연락 기록 판의 날 칸을 닫으므로 두 판이 같은 운영 판 캐시를 읽는다.
 */
'use client';

import { Temporal } from '@eatbid/domain';
import Link from 'next/link';

import type { OperatorFirmV1Response } from '@/api/operator';
import { buildFirmBrowseRoute } from '@/routing/admin';

import { NoteBoard } from '@/app/(admin)/admin/_notes/components/note-board';
import { useFirm } from '../hooks/use-firm';
import { declineStanding, mapSearchOf } from '../utils/present-firm';
import { DeclinePanel } from './decline-panel';
import { FirmSharedPanel } from './firm-shared-panel';
import { OurCustomersPanel } from './our-customers-panel';
import { PhonePanel } from './phone-panel';

interface FirmOperationsProps {
  readonly initial: OperatorFirmV1Response;
  readonly firmName: string;
}

export function FirmOperations({ initial, firmName }: FirmOperationsProps) {
  const firm = useFirm(initial);
  const { supplierPartyId } = firm.firm;
  const today = Temporal.Instant.from(firm.asOf).toZonedDateTimeISO('Asia/Seoul').toPlainDate();
  const declined = declineStanding(firm.decline.changes).kind === 'on';

  return (
    <div className='grid min-w-0 content-start gap-4'>
      <OurCustomersPanel customers={firm.ourCustomers} count={firm.ourCustomerCount} />
      <FirmSharedPanel supplierPartyId={supplierPartyId} firmName={firmName} today={today} />
      <NoteBoard target={{ kind: 'firm', supplierPartyId }} followUpClosed={declined} />
      <DeclinePanel
        supplierPartyId={supplierPartyId}
        changes={firm.decline.changes}
        today={today}
      />
      <PhonePanel
        supplierPartyId={supplierPartyId}
        phone={firm.phone}
        mapSearch={mapSearchOf(firm.firm.supplierLabel, firm.region)}
        today={today}
      />
      {firm.valueCheckReason === null ? null : (
        <p className='rounded-panel bg-panel px-3.5 py-3 text-body'>
          <span className='text-ink-3'>업체 점검 대상 · </span>
          {firm.valueCheckReason}
        </p>
      )}
      <Link
        href={buildFirmBrowseRoute(supplierPartyId)}
        className='justify-self-start px-1 text-label font-semibold text-brand-strong hover:underline'
      >
        이 업체 값 보기
      </Link>
    </div>
  );
}
