/**
 * @module 책임: 업체 한 곳 화면의 머리를 그린다. 뒤로 가기, 상호와 주로 넣는 지역·품목, 통화하기 전에 알아야 할 고객, 기록을 보낸 업체, 맡은 사람,
 * 전화할 곳의 차례와 전화하기가 한 줄에 선다(#1689·#1693).
 */
'use client';

import Link from 'next/link';

import type { OperatorFirmV1Response } from '@/api/operator';
import type { OperatorCallSheetV1Response } from '@/api/operator-calls';
import { businessNumberText } from '@/app/(admin)/admin/_utils/operator-text';
import type { Holder } from '@/app/(admin)/admin/firms/_call-firm/utils/call-standing';
import {
  presentCallFirm,
  recordFirmsText
} from '@/app/(admin)/admin/firms/_call-firm/utils/present-call-firm';
import { HolderTag } from '@/app/(admin)/admin/firms/_call-list/components/holder-tag';
import { StartCallButton } from '@/app/(admin)/admin/firms/_call-list/components/start-call-button';
import { firmName } from '@/capabilities/operator-firm-browse';
import { CALL_LIST_ROUTE } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { BackButton } from '@/shared/ui/back-button';
import { buttonVariants } from '@/shared/ui/button';
import { CopyValue } from '@/shared/ui/copy-value';
import { Icons } from '@/shared/ui/icons';

import { useCallSheet } from '../hooks/use-call-sheet';
import { CallPlace } from './call-place';
import { DeclineTag } from './decline-tag';

interface FirmHeadProps {
  readonly titleId: string;
  readonly initialFirm: OperatorFirmV1Response;
  readonly initialSheet: OperatorCallSheetV1Response;
}

// 회색 바탕 위에 바로 서는 단추라 흰 면과 테두리로 구분한다.
const ON_GROUND = 'border-line bg-panel hover:bg-surface';
const BACK = (
  <>
    <Icons.arrowLeft aria-hidden />
    뒤로
  </>
);

export function FirmHead({ titleId, initialFirm, initialSheet }: FirmHeadProps) {
  const sheet = useCallSheet(initialSheet);
  const { firm } = initialFirm;
  const name = firmName(firm);
  const call = presentCallFirm(sheet.firm, sheet);
  const records = recordFirmsText(sheet.firm.seatRecordFirms);
  const toCall = { supplierPartyId: call.id, name, placeText: call.placeText };
  // 상호가 없으면 제목이 이미 사업자번호다.
  const businessNumber = firm.supplierLabel === null ? null : firm.businessNumber;
  return (
    <header data-slot='firm-head' className='flex flex-wrap items-center gap-x-4 gap-y-2'>
      <BackButton
        label={BACK}
        variant='outline'
        className={ON_GROUND}
        fallback={
          <Link
            href={CALL_LIST_ROUTE}
            className={cn(buttonVariants({ variant: 'outline' }), ON_GROUND)}
          >
            {BACK}
          </Link>
        }
      />
      <div className='min-w-0 flex-1 basis-56'>
        <div className='flex flex-wrap items-center gap-x-2 gap-y-0.5'>
          <h1
            id={titleId}
            className='text-title font-extrabold tracking-tight break-keep wrap-anywhere'
          >
            {name}
          </h1>
          <DeclineTag initial={initialFirm} />
        </div>
        <p className='flex flex-wrap gap-x-3 text-control text-ink-2 tabular-nums'>
          <span>{call.placeText}</span>
          {businessNumber === null ? null : (
            <span>
              사업자번호{' '}
              {/* 업체를 찾는 다른 사이트에 붙여 넣는 값이라 하이픈을 뺀다. 열 자리만 받는 칸이 있다. */}
              <CopyValue
                chip
                value={businessNumber}
                label='사업자번호'
                className='relative inline-flex items-baseline gap-2 rounded-focus after:absolute after:-inset-x-1 after:-inset-y-2'
              >
                {businessNumberText(businessNumber)}
              </CopyValue>
            </span>
          )}
        </p>
      </div>
      {call.seatCustomers === null && records === null ? null : (
        <div className='min-w-0 text-control font-semibold wrap-anywhere text-caution'>
          {call.seatCustomers === null ? null : <p>이 지역·품목 고객 · {call.seatCustomers}</p>}
          {records === null ? null : <p>같은 지역·품목에서 이미 기록을 보낸 업체 · {records}</p>}
        </div>
      )}
      <HolderNote holder={call.holder} />
      <CallPlace firm={toCall} declined={sheet.firm.declined} place={sheet.place} />
      {call.next.kind === 'ready' || call.next.kind === 'resume' ? (
        <StartCallButton firm={toCall} next={call.next} />
      ) : null}
    </header>
  );
}

/** 다른 담당자가 통화하거나 맡은 업체에 함께 전화하지 않게, 번호를 보기 전에 읽는 자리에 둔다. */
function HolderNote({ holder }: { readonly holder: Holder }) {
  switch (holder.kind) {
    case 'on-call':
      return <HolderTag holder={holder} />;
    case 'held':
      return (
        <div className='flex flex-wrap items-center gap-x-2'>
          <HolderTag holder={holder} />
          <p className='text-control text-ink-2 tabular-nums'>{holder.through}</p>
        </div>
      );
    case 'open':
    case 'closed':
      return null;
  }
}
