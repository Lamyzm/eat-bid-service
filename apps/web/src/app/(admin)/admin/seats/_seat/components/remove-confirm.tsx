/** @module 책임: 고객을 자리에서 빼기 전에 어느 자리에서 누구를 빼는지 한 번 더 묻는 창을 그린다(#1600). */
'use client';

import { useState, type ReactNode } from 'react';

import type { OperatorSeatAccount } from '@/api/operator';
import { seatCustomerNoun } from '@/app/(admin)/admin/_utils/seat-names';
import {
  AppDialog,
  AppDialogClose,
  AppDialogDescription,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
import { LoadingButton } from '@/shared/ui/loading-button';

import type { SeatCommands } from '../hooks/use-seat-commands';
import { customerNo } from '../utils/present-seat';

interface RemoveConfirmProps {
  /** `경남 김해시 육류` */
  readonly seatTitle: string;
  /** 뺄 고객이다. null이면 닫혀 있다. */
  readonly account: OperatorSeatAccount | null;
  readonly remove: SeatCommands['remove'];
  readonly failure: ReactNode;
  /** 뺐다. 뒤이어 `onClose`도 부른다. */
  readonly onRemoved: (account: OperatorSeatAccount) => void;
  readonly onClose: () => void;
}

export function RemoveConfirm({
  seatTitle,
  account,
  remove,
  failure,
  onRemoved,
  onClose
}: RemoveConfirmProps) {
  // 닫히는 동안에도 이름이 남아 있어야 글이 먼저 비지 않는다.
  const [shown, setShown] = useState(account);
  if (account !== null && account !== shown) setShown(account);
  return (
    <AppDialog
      variant='confirm'
      open={account !== null}
      onOpenChange={(next) => {
        if (next || remove.isPending) return;
        remove.reset();
        onClose();
      }}
    >
      <AppDialogHeader>
        <AppDialogTitle className='leading-snug'>
          {seatTitle} 자리에서 {shown === null ? null : seatCustomerNoun(shown.name)} 빼기
        </AppDialogTitle>
        <AppDialogDescription className='tabular-nums'>
          {shown === null ? null : customerNo(shown.workspaceId)}
        </AppDialogDescription>
      </AppDialogHeader>
      <AppDialogFooter message={remove.isError ? failure : null}>
        <AppDialogClose />
        <LoadingButton
          className='bg-danger text-on-brand hover:bg-danger/90'
          loading={remove.isPending}
          onClick={() => {
            if (account === null) return;
            remove.mutate(account, {
              onSuccess: () => {
                onRemoved(account);
                onClose();
              }
            });
          }}
        >
          빼기
        </LoadingButton>
      </AppDialogFooter>
    </AppDialog>
  );
}
