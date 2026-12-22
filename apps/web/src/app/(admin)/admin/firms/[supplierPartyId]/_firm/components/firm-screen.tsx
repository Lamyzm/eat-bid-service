/**
 * @module 책임: 업체 한 곳 화면을 조립한다 — 머리(상호·영업 안 함 표지·사업자번호, 오른쪽에 업체 둘러보기 막대), 왼쪽은 업체 장부 표,
 * 오른쪽은 운영 판(admin-ia spec §1.4, README §5.4, #712·#1176). 좁은 폭에서는 운영 판을 먼저 쌓는다 — 이 화면의 일은 연락을 적는 것이다.
 */
import { Temporal } from '@eatbid/domain';
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { OperatorFirmLedgerRead, OperatorFirmV1Response } from '@/api/operator';
import { firmName } from '@/capabilities/operator-firm-browse';
import { Icons } from '@/shared/ui/icons';
import { PageFrame } from '@/shared/ui/page-frame';

import { businessNumberText } from '@/app/(admin)/admin/_utils/operator-text';
import { DeclineTag } from './decline-tag';
import { FirmOperations } from './firm-operations';
import { LedgerTable } from './ledger-table';

interface FirmScreenProps {
  readonly firm: OperatorFirmV1Response;
  readonly ledger: OperatorFirmLedgerRead | null;
  /** 업체 둘러보기 막대다. 머리 줄 오른쪽에 선다. */
  readonly tools: ReactNode;
}

export function FirmScreen({ firm, ledger, tools }: FirmScreenProps) {
  const today = Temporal.Instant.from(firm.asOf).toZonedDateTimeISO('Asia/Seoul').toPlainDate();
  const name = firmName(firm.firm);
  // 상호가 없으면 제목이 이미 사업자번호다. 지역은 가장 최근 공고 하나의 제한지역이라 머리에 두지 않고 지도 검색에만 쓴다.
  const businessNumber =
    firm.firm.supplierLabel !== null && firm.firm.businessNumber !== null
      ? businessNumberText(firm.firm.businessNumber)
      : null;

  return (
    <PageFrame width='flow' labelledBy='firm-title' slot='admin-firm' className='gap-4 pt-5'>
      <div className='flex flex-wrap items-start justify-between gap-x-6 gap-y-3'>
        <div data-slot='firm-head' className='grid gap-1'>
          <div className='flex flex-wrap items-center gap-2'>
            <Link
              href='/admin'
              aria-label='할 일'
              className='pressable grid size-10 place-items-center rounded-control text-ink-3 hover:bg-press focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none'
            >
              <Icons.chevronLeft aria-hidden className='size-5' />
            </Link>
            <h1 id='firm-title' className='text-title font-extrabold tracking-tight text-balance'>
              {name}
            </h1>
            <DeclineTag initial={firm} />
          </div>
          {businessNumber === null ? null : (
            <p className='ps-12 text-label text-ink-3 tabular-nums'>사업자번호 {businessNumber}</p>
          )}
        </div>
        {tools}
      </div>
      <div className='grid gap-4 lg:grid-cols-[minmax(0,1fr)_26rem]'>
        <div className='order-2 min-w-0 lg:order-1'>
          <LedgerTable supplierPartyId={firm.firm.supplierPartyId} ledger={ledger} today={today} />
        </div>
        <div className='order-1 lg:order-2'>
          <FirmOperations initial={firm} firmName={name} />
        </div>
      </div>
    </PageFrame>
  );
}
