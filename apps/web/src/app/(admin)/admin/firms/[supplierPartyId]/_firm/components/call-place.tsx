/** @module 책임: 업체가 전화할 곳의 몇 번째인지 보이거나, 아직 담지 않았으면 담는 단추를 그린다(#1689). */
'use client';

import Link from 'next/link';

import type { OperatorCallSheetV1Response } from '@/api/operator-calls';
import { SeatTakenDialog } from '@/app/(admin)/admin/firms/_call-list/components/seat-taken-dialog';
import {
  useAddFirm,
  type FirmToAdd
} from '@/app/(admin)/admin/firms/_call-list/hooks/use-add-firm';
import { buildCallListRoute } from '@/routing/admin';
import { cn } from '@/shared/lib/cn';
import { buttonVariants } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import { useReplacementFocus } from '@/app/(admin)/admin/firms/_hooks/use-replacement-focus';

interface CallPlaceProps {
  readonly firm: FirmToAdd;
  readonly declined: boolean;
  /** 담겨 있지 않으면 null이다. */
  readonly place: OperatorCallSheetV1Response['place'];
}

export function CallPlace({ firm, declined, place }: CallPlaceProps) {
  const adding = useAddFirm();
  const { replacement, expectChange, forgetChange } = useReplacementFocus(
    place === null ? 'add' : 'place'
  );
  return (
    <>
      {place !== null ? (
        <Link
          ref={replacement}
          href={buildCallListRoute(firm.supplierPartyId)}
          className={cn(
            buttonVariants({ variant: 'ghost' }),
            'bg-brand-weak text-brand-strong tabular-nums hover:bg-brand-weak-2'
          )}
        >
          전화할 곳 {place.at}번째
        </Link>
      ) : declined ? null : (
        <LoadingButton
          variant='outline'
          className='border-line bg-panel hover:bg-surface'
          loading={adding.sending.has(firm.supplierPartyId)}
          onClick={() => {
            expectChange();
            void adding.add(firm);
          }}
        >
          전화할 곳에 담기
        </LoadingButton>
      )}
      <SeatTakenDialog
        purpose='add'
        taken={adding.taken}
        sending={adding.sending.size > 0}
        onConfirm={adding.addAnyway}
        onDismiss={() => {
          forgetChange();
          adding.dismiss();
        }}
      />
    </>
  );
}
