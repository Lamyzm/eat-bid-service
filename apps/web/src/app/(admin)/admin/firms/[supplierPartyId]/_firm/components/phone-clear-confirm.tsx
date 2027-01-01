/** @module 책임: 업체 전화번호를 지우기 전에 어느 번호인지 보이고 한 번 더 묻는 창을 그린다. 번호는 이력이 없어 지우면 다시 찾아 적어야 한다(#1689). */
'use client';

import { useEffect } from 'react';

import { dropHeldEnter, useClickGuard } from '@/shared/lib/use-click-guard';
import {
  AppDialog,
  AppDialogClose,
  AppDialogDescription,
  AppDialogFooter,
  AppDialogHeader,
  AppDialogTitle
} from '@/shared/ui/app-dialog';
import { Button } from '@/shared/ui/button';

interface PhoneClearConfirmProps {
  readonly open: boolean;
  readonly phoneNumber: string;
  readonly onClear: () => void;
  readonly onClose: () => void;
}

export function PhoneClearConfirm({ open, phoneNumber, onClear, onClose }: PhoneClearConfirmProps) {
  const guard = useClickGuard();
  useEffect(() => {
    if (open) guard.start();
  }, [open, guard]);
  return (
    <AppDialog
      variant='confirm'
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      {/* 창을 연 두 번 누르기의 둘째 누름이 `지우기`에 떨어지지 않게 한다. */}
      <div className='contents' onClickCapture={guard.swallow} onKeyDownCapture={dropHeldEnter}>
        <AppDialogHeader>
          <AppDialogTitle>번호 지우기</AppDialogTitle>
          <AppDialogDescription>
            <span className='block tabular-nums'>{phoneNumber}</span>
            <span className='mt-3 block text-ink-1'>번호와 번호 출처를 함께 지워요.</span>
          </AppDialogDescription>
        </AppDialogHeader>
        <AppDialogFooter>
          <AppDialogClose>취소</AppDialogClose>
          <Button className='bg-danger text-on-brand hover:bg-danger/90' onClick={onClear}>
            지우기
          </Button>
        </AppDialogFooter>
      </div>
    </AppDialog>
  );
}
