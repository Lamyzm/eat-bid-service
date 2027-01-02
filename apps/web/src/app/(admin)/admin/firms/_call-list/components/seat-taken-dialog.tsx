/** @module 책임: 업체의 지역·품목에 이미 고객이 있을 때, 누구인지 보이고 그래도 담거나 전화할지 묻는 창을 그린다(#1689·#1693). */
'use client';

import { useRef, useState } from 'react';

import { seatCustomerName } from '@/app/(admin)/admin/_utils/seat-names';
import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
import { Button } from '@/shared/ui/button';
import { LoadingButton } from '@/shared/ui/loading-button';

import type { SeatTaken } from '../hooks/use-add-firm';

const WORDS = {
  add: { dismiss: '담지 않기', confirm: '전화할 곳에 담기' },
  call: { dismiss: '전화하지 않기', confirm: '전화하기' }
} as const;

interface SeatTakenDialogProps {
  readonly purpose: keyof typeof WORDS;
  /** null이면 닫혀 있다. */
  readonly taken: SeatTaken | null;
  readonly sending: boolean;
  readonly onConfirm: () => void;
  readonly onDismiss: () => void;
}

export function SeatTakenDialog({
  purpose,
  taken,
  sending,
  onConfirm,
  onDismiss
}: SeatTakenDialogProps) {
  const words = WORDS[purpose];
  const keepOut = useRef<HTMLButtonElement>(null);
  // 닫히는 움직임이 도는 동안에도 마지막에 물은 업체를 그대로 둔다. 비우면 창이 쪼그라들며 사라진다.
  const [shown, setShown] = useState(taken);
  if (taken !== null && taken !== shown) setShown(taken);
  return (
    <AppDialog
      variant='confirm'
      open={taken !== null}
      onOpenChange={(open) => {
        if (!open && !sending) onDismiss();
      }}
      // 이어 누른 Enter가 바로 담거나 전화하지 않게, 하지 않는 쪽에서 시작한다.
      initialFocus={() => keepOut.current}
    >
      <AppDialogHeader>
        <AppDialogTitle>이미 고객이 있는 지역·품목이에요</AppDialogTitle>
      </AppDialogHeader>
      <AppDialogBody>
        {shown === null ? null : (
          <div className='grid gap-3'>
            <p className='text-section font-bold wrap-anywhere'>{shown.firm.name}</p>
            <dl className='grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-control'>
              <dt className='text-ink-2'>지역·품목</dt>
              <dd className='font-semibold'>{shown.firm.placeText}</dd>
              <dt className='text-ink-2'>고객</dt>
              <dd className='font-semibold wrap-anywhere'>
                {shown.customers.map(({ name }) => seatCustomerName(name)).join(', ')}
              </dd>
            </dl>
          </div>
        )}
      </AppDialogBody>
      <AppDialogFooter>
        <Button ref={keepOut} variant='outline' disabled={sending} onClick={onDismiss}>
          {words.dismiss}
        </Button>
        <LoadingButton loading={sending} onClick={onConfirm}>
          {words.confirm}
        </LoadingButton>
      </AppDialogFooter>
    </AppDialog>
  );
}
